const crypto = require("crypto");
const mongoose = require("mongoose");
const PDFDocument = require("pdfkit");
const { env } = require("../config/env");
const Transaction = require("../models/Transaction");
const WebhookEvent = require("../models/WebhookEvent");
const AuditLog = require("../models/AuditLog");
const Order = require("../models/Order");
const { setOrderHooks } = require("./orderService");
const {
  generateGatewayPaymentId,
  generateInvoiceNumber,
  verifyWebhookSignature,
} = require("./paymentGatewayMock");
const { badRequest, forbidden, notFound, unauthorized } = require("../utils/errors");

const ALLOWED_MODES = new Set(["CARD", "UPI", "COD", "NETBANKING", "WALLET"]);
const ALLOWED_SORT_FIELDS = {
  createdAt: "createdAt",
  date: "createdAt",
  amount: "amountPaise",
  amountPaise: "amountPaise",
};

// Monotonic forward-only state transitions: out-of-order events can never move status backwards
const ALLOWED_TRANSITIONS = {
  pending: new Set(["success", "failed"]),
  success: new Set(["refunded"]),
  failed: new Set([]),
  refunded: new Set([]),
};

const EVENT_BY_STATUS = {
  success: "payment_succeeded",
  failed: "payment_failed",
  refunded: "refunded",
};

function normalizeMode(mode) {
  const upper = String(mode || "CARD").trim().toUpperCase();
  return ALLOWED_MODES.has(upper) ? upper : "CARD";
}

async function recordTransactionForOrder(
  { userId, orderId, amountPaise, mode, status = "success" },
  { session = null } = {}
) {
  const gatewayPaymentId = generateGatewayPaymentId();
  const invoiceNumber = generateInvoiceNumber();
  const normalizedMode = normalizeMode(mode);

  const txPayload = {
    userId,
    orderId: orderId || null,
    gatewayPaymentId,
    invoiceNumber,
    mode: normalizedMode,
    amountPaise: Math.max(0, Math.round(Number(amountPaise || 0))),
    status,
    createdAt: new Date(),
  };

  const [txDoc] = session
    ? await Transaction.create([txPayload], { session })
    : [await Transaction.create(txPayload)];

  const auditEntries = [
    {
      transactionId: txDoc._id,
      event: "created",
      fromStatus: null,
      toStatus: "pending",
      actor: "checkout",
      timestamp: new Date(),
      metadata: { orderId, mode: normalizedMode, gateway: "signed_mock" },
    },
  ];

  if (status === "success" || status === "failed") {
    auditEntries.push({
      transactionId: txDoc._id,
      event: EVENT_BY_STATUS[status],
      fromStatus: "pending",
      toStatus: status,
      actor: "gateway_mock",
      timestamp: new Date(),
      metadata: { gatewayPaymentId },
    });
  }

  if (session) {
    await AuditLog.create(auditEntries, { session, ordered: true });
  } else {
    await AuditLog.insertMany(auditEntries, { ordered: true });
  }

  return txDoc.toObject();
}

// Wire Task C checkout to Task E transaction + audit recording
setOrderHooks({ onTransactionRecord: recordTransactionForOrder });

function buildTransactionFilter(userId, query = {}) {
  const filter = { userId: new mongoose.Types.ObjectId(String(userId)) };

  if (query.status) {
    filter.status = query.status;
  }
  if (query.mode) {
    filter.mode = normalizeMode(query.mode);
  }
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) {
      filter.createdAt.$gte = new Date(query.from);
    }
    if (query.to) {
      const toDate = new Date(query.to);
      // Include end of day when date-only string is supplied
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(query.to))) {
        toDate.setUTCHours(23, 59, 59, 999);
      }
      filter.createdAt.$lte = toDate;
    }
  }
  if (query.minAmountPaise !== undefined || query.maxAmountPaise !== undefined) {
    filter.amountPaise = {};
    if (query.minAmountPaise !== undefined) {
      filter.amountPaise.$gte = Number(query.minAmountPaise);
    }
    if (query.maxAmountPaise !== undefined) {
      filter.amountPaise.$lte = Number(query.maxAmountPaise);
    }
  }

  return filter;
}

function encodeCursor(doc, sortField) {
  const payload = {
    v:
      sortField === "createdAt"
        ? new Date(doc.createdAt).toISOString()
        : Number(doc[sortField]),
    id: String(doc._id),
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodeCursor(cursorStr, sortField) {
  try {
    const parsed = JSON.parse(Buffer.from(String(cursorStr), "base64url").toString("utf8"));
    if (!parsed || !parsed.id || !mongoose.isValidObjectId(parsed.id)) {
      throw new Error("Invalid cursor id");
    }
    const val =
      sortField === "createdAt" ? new Date(parsed.v) : Number(parsed.v);
    if (
      (sortField === "createdAt" && Number.isNaN(val.getTime())) ||
      (sortField !== "createdAt" && !Number.isFinite(val))
    ) {
      throw new Error("Invalid cursor value");
    }
    return { val, id: new mongoose.Types.ObjectId(parsed.id) };
  } catch {
    throw badRequest("Invalid pagination cursor", "INVALID_CURSOR");
  }
}

async function listTransactions(userId, query = {}) {
  const sortField = ALLOWED_SORT_FIELDS[query.sortBy] || "createdAt";
  const sortOrder = query.sortDir === "asc" ? 1 : -1;
  const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);

  const baseFilter = buildTransactionFilter(userId, query);
  const queryFilter = { ...baseFilter };

  if (query.cursor) {
    const { val, id } = decodeCursor(query.cursor, sortField);
    const op = sortOrder === -1 ? "$lt" : "$gt";
    queryFilter.$or = [
      { [sortField]: { [op]: val } },
      { [sortField]: val, _id: { [op]: id } },
    ];
  }

  const sortSpec = { [sortField]: sortOrder, _id: sortOrder };

  const docs = await Transaction.find(queryFilter)
    .sort(sortSpec)
    .limit(limit + 1)
    .lean();

  const hasMore = docs.length > limit;
  const items = hasMore ? docs.slice(0, limit) : docs;
  const nextCursor =
    hasMore && items.length > 0 ? encodeCursor(items[items.length - 1], sortField) : null;

  return {
    items: items.map((item) => ({
      ...item,
      amount: item.amountPaise / 100,
    })),
    nextCursor,
    hasMore,
  };
}

async function processWebhook(rawBody, signatureHeader, body) {
  if (!verifyWebhookSignature(rawBody, signatureHeader)) {
    throw unauthorized("Invalid payment webhook signature", "INVALID_WEBHOOK_SIGNATURE");
  }

  const { eventId, type, gatewayPaymentId, status, metadata = {} } = body;

  // Insert eventId atomically first via unique index so concurrent duplicates short-circuit without lock contention
  try {
    await WebhookEvent.create({ eventId, type, processedAt: new Date() });
  } catch (err) {
    if (err && err.code === 11000) {
      return { received: true, duplicate: true };
    }
    throw err;
  }

  const session = await mongoose.startSession();
  let outcome = null;

  try {
    await session.withTransaction(async () => {
      const tx = await Transaction.findOne({ gatewayPaymentId }).session(session);
      if (!tx) {
        throw notFound("Transaction not found for gatewayPaymentId", "TRANSACTION_NOT_FOUND");
      }

      const allowedNext = ALLOWED_TRANSITIONS[tx.status] || new Set();
      if (!allowedNext.has(status)) {
        // Out-of-order or backward event: record audit note without altering status
        await AuditLog.create(
          [
            {
              transactionId: tx._id,
              event: "webhook_ignored",
              fromStatus: tx.status,
              toStatus: tx.status,
              actor: "webhook",
              timestamp: new Date(),
              metadata: { eventId, type, attemptedStatus: status, reason: "out_of_order" },
            },
          ],
          { session }
        );
        outcome = {
          received: true,
          duplicate: false,
          ignoredOutOfOrder: true,
          status: tx.status,
        };
        return;
      }

      const prevStatus = tx.status;
      tx.status = status;
      await tx.save({ session });

      if (tx.orderId) {
        const orderPaymentStatus =
          status === "success"
            ? "paid"
            : status === "refunded"
            ? "refunded"
            : status === "failed"
            ? "failed"
            : "pending";
        await Order.updateOne(
          { _id: tx.orderId },
          { $set: { paymentStatus: orderPaymentStatus } },
          { session }
        );
      }

      await AuditLog.create(
        [
          {
            transactionId: tx._id,
            event: EVENT_BY_STATUS[status],
            fromStatus: prevStatus,
            toStatus: status,
            actor: "webhook",
            timestamp: new Date(),
            metadata: { eventId, type, ...metadata },
          },
        ],
        { session }
      );

      outcome = {
        received: true,
        duplicate: false,
        ignoredOutOfOrder: false,
        transactionId: String(tx._id),
        status,
      };
    });
    return outcome;
  } catch (err) {
    // Allow retries if transaction aborted before applying
    await WebhookEvent.deleteOne({ eventId }).catch(() => {});
    throw err;
  } finally {
    await session.endSession();
  }
}

async function getTransactionAudit(userId, transactionId) {
  const tx = await Transaction.findById(transactionId).lean();
  if (!tx) {
    throw notFound("Transaction not found", "TRANSACTION_NOT_FOUND");
  }
  if (String(tx.userId) !== String(userId)) {
    throw forbidden("You cannot access another user's transaction");
  }

  const logs = await AuditLog.find({ transactionId: tx._id })
    .sort({ timestamp: 1, _id: 1 })
    .lean();

  return {
    transaction: { ...tx, amount: tx.amountPaise / 100 },
    auditLogs: logs,
  };
}

function escapeCsvCell(value) {
  let str = value === null || value === undefined ? "" : String(value);
  // Protect Excel / Google Sheets against CSV formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function streamTransactionsCsv(userId, query, res) {
  const sortField = ALLOWED_SORT_FIELDS[query.sortBy] || "createdAt";
  const sortOrder = query.sortDir === "asc" ? 1 : -1;
  const filter = buildTransactionFilter(userId, query);
  const sortSpec = { [sortField]: sortOrder, _id: sortOrder };

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="transactions.csv"');

  const header =
    [
      "Invoice Number",
      "Transaction ID",
      "Gateway Payment ID",
      "Order ID",
      "Mode",
      "Amount (INR)",
      "Status",
      "Created At",
    ].join(",") + "\n";

  res.write(header);

  const cursor = Transaction.find(filter).sort(sortSpec).lean().cursor({ batchSize: 500 });

  for await (const doc of cursor) {
    const line =
      [
        escapeCsvCell(doc.invoiceNumber),
        escapeCsvCell(doc._id),
        escapeCsvCell(doc.gatewayPaymentId),
        escapeCsvCell(doc.orderId || ""),
        escapeCsvCell(doc.mode),
        escapeCsvCell((Number(doc.amountPaise || 0) / 100).toFixed(2)),
        escapeCsvCell(doc.status),
        escapeCsvCell(new Date(doc.createdAt).toISOString()),
      ].join(",") + "\n";

    if (!res.write(line)) {
      await new Promise((resolve) => res.once("drain", resolve));
    }
  }

  res.end();
}

async function streamTransactionReceiptPdf(userId, transactionId, res) {
  const tx = await Transaction.findById(transactionId).lean();
  if (!tx) {
    throw notFound("Transaction not found", "TRANSACTION_NOT_FOUND");
  }
  if (String(tx.userId) !== String(userId)) {
    throw forbidden("You cannot access another user's receipt");
  }

  const order = tx.orderId
    ? await Order.findById(tx.orderId).populate("items.productId").lean()
    : null;

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="receipt-${tx.invoiceNumber}.pdf"`
  );

  const doc = new PDFDocument({ margin: 50, size: "A4" });
  doc.pipe(res);

  doc.fontSize(22).text("MYNTRA CLONE — TAX RECEIPT", { align: "left" });
  doc.moveDown(0.5);
  doc.fontSize(11).text(`Invoice Number: ${tx.invoiceNumber}`);
  doc.text(`Transaction ID: ${tx._id}`);
  doc.text(`Gateway Payment ID: ${tx.gatewayPaymentId}`);
  doc.text(`Date: ${new Date(tx.createdAt).toISOString()}`);
  doc.text(`Payment Mode: ${tx.mode}`);
  doc.text(`Status: ${String(tx.status).toUpperCase()}`);
  doc.moveDown();

  if (order) {
    doc.fontSize(14).text("Order Items");
    doc.moveDown(0.4);
    for (const item of order.items || []) {
      const name = item.productId?.name || "Item";
      const brand = item.productId?.brand || "";
      const lineTotal = ((item.pricePaise || item.price * 100) * item.quantity) / 100;
      doc
        .fontSize(11)
        .text(
          `${brand} ${name} (Size: ${item.size}) x ${item.quantity} — INR ${lineTotal.toFixed(2)}`
        );
    }
    doc.moveDown();
    doc.text(`Subtotal: INR ${(Number(order.subtotalPaise || 0) / 100).toFixed(2)}`);
    doc.text(`Shipping: INR ${(Number(order.shippingPaise || 0) / 100).toFixed(2)}`);
    doc.text(`Tax: INR ${(Number(order.taxPaise || 0) / 100).toFixed(2)}`);
  }

  doc.moveDown(0.5);
  doc
    .fontSize(14)
    .text(`Total Amount: INR ${(Number(tx.amountPaise || 0) / 100).toFixed(2)}`);

  doc.end();
}

function createReceiptDownloadToken(userId, transactionId, ttlMs = 60_000) {
  const exp = Date.now() + ttlMs;
  const payload = `${String(userId)}:${String(transactionId)}:${exp}`;
  const sig = crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update(payload)
    .digest("hex");
  return Buffer.from(`${payload}:${sig}`, "utf8").toString("base64url");
}

function verifyReceiptDownloadToken(tokenStr, transactionId) {
  try {
    const decoded = Buffer.from(String(tokenStr), "base64url").toString("utf8");
    const [userId, txId, expStr, sig] = decoded.split(":");
    if (!userId || !txId || !expStr || !sig) return null;
    if (String(txId) !== String(transactionId)) return null;
    if (Date.now() > Number(expStr)) return null;
    const expectedSig = crypto
      .createHmac("sha256", env.JWT_SECRET)
      .update(`${userId}:${txId}:${expStr}`)
      .digest("hex");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return userId;
  } catch {
    return null;
  }
}

module.exports = {
  recordTransactionForOrder,
  listTransactions,
  processWebhook,
  getTransactionAudit,
  streamTransactionsCsv,
  streamTransactionReceiptPdf,
  escapeCsvCell,
  createReceiptDownloadToken,
  verifyReceiptDownloadToken,
};
