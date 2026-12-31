const mongoose = require("mongoose");
const request = require("supertest");
const { createApp } = require("../app");
const Transaction = require("../models/Transaction");
const WebhookEvent = require("../models/WebhookEvent");
const AuditLog = require("../models/AuditLog");
const Product = require("../models/Product");
const { signWebhookPayload } = require("../services/paymentGatewayMock");
const { escapeCsvCell } = require("../services/transactionService");
const { startTestDb, clearTestDb, stopTestDb } = require("./testHelper");

const app = createApp();

describe("Task E: Transactions, Signed Webhooks, Audit, CSV & PDF", () => {
  let tokenA;
  let userA;
  let tokenB;

  beforeAll(async () => {
    await startTestDb();
    await Promise.all([
      Transaction.syncIndexes(),
      WebhookEvent.syncIndexes(),
      AuditLog.syncIndexes(),
    ]);
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    const resA = await request(app).post("/user/signup").send({
      fullName: "Tx User A",
      email: "txa@example.com",
      password: "Password123!",
    });
    tokenA = resA.body.token;
    userA = resA.body.user;

    const resB = await request(app).post("/user/signup").send({
      fullName: "Tx User B",
      email: "txb@example.com",
      password: "Password123!",
    });
    tokenB = resB.body.token;
  });

  test("rejects bad webhook signature and deduplicates 5 parallel identical webhooks", async () => {
    const tx = await Transaction.create({
      userId: userA._id,
      gatewayPaymentId: "MOCKPAY_TEST_1",
      invoiceNumber: "INV-202612-0001",
      mode: "CARD",
      amountPaise: 150000,
      status: "pending",
    });

    const payload = {
      eventId: "evt_parallel_1",
      type: "payment.captured",
      gatewayPaymentId: "MOCKPAY_TEST_1",
      status: "success",
    };

    // Bad signature rejected
    await request(app)
      .post("/transactions/webhook")
      .set("X-Payment-Signature", "deadbeef")
      .send(payload)
      .expect(401);

    const raw = JSON.stringify(payload);
    const sig = signWebhookPayload(raw);

    // 5 parallel identical webhooks -> 1 applied, 4 duplicates returning 200
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post("/transactions/webhook")
          .set("Content-Type", "application/json")
          .set("X-Payment-Signature", sig)
          .send(raw)
      )
    );

    results.forEach((r) => expect(r.status).toBe(200));
    const appliedCount = results.filter((r) => r.body.duplicate === false).length;
    const duplicateCount = results.filter((r) => r.body.duplicate === true).length;
    expect(appliedCount).toBe(1);
    expect(duplicateCount).toBe(4);

    const refreshed = await Transaction.findById(tx._id).lean();
    expect(refreshed.status).toBe("success");
    expect(await WebhookEvent.countDocuments({ eventId: "evt_parallel_1" })).toBe(1);

    // Out-of-order backward transition (success -> pending/failed) cannot move status backwards
    const backwardPayload = {
      eventId: "evt_backward_1",
      type: "payment.failed",
      gatewayPaymentId: "MOCKPAY_TEST_1",
      status: "failed",
    };
    const backRaw = JSON.stringify(backwardPayload);
    const backRes = await request(app)
      .post("/transactions/webhook")
      .set("Content-Type", "application/json")
      .set("X-Payment-Signature", signWebhookPayload(backRaw))
      .send(backRaw)
      .expect(200);
    expect(backRes.body.ignoredOutOfOrder).toBe(true);
    expect((await Transaction.findById(tx._id).lean()).status).toBe("success");

    // Forward transition (success -> refunded) succeeds
    const refundPayload = {
      eventId: "evt_refund_1",
      type: "payment.refunded",
      gatewayPaymentId: "MOCKPAY_TEST_1",
      status: "refunded",
    };
    const refundRaw = JSON.stringify(refundPayload);
    await request(app)
      .post("/transactions/webhook")
      .set("Content-Type", "application/json")
      .set("X-Payment-Signature", signWebhookPayload(refundRaw))
      .send(refundRaw)
      .expect(200);
    expect((await Transaction.findById(tx._id).lean()).status).toBe("refunded");
  });

  test("supports filter, sort combinations, and cursor pagination without duplicates", async () => {
    const base = new Date("2026-12-01T10:00:00.000Z").getTime();
    await Transaction.insertMany([
      {
        userId: userA._id,
        gatewayPaymentId: "GP_1",
        invoiceNumber: "INV-1",
        mode: "CARD",
        amountPaise: 50000,
        status: "success",
        createdAt: new Date(base + 1000),
      },
      {
        userId: userA._id,
        gatewayPaymentId: "GP_2",
        invoiceNumber: "INV-2",
        mode: "UPI",
        amountPaise: 120000,
        status: "success",
        createdAt: new Date(base + 2000),
      },
      {
        userId: userA._id,
        gatewayPaymentId: "GP_3",
        invoiceNumber: "INV-3",
        mode: "CARD",
        amountPaise: 80000,
        status: "failed",
        createdAt: new Date(base + 2000), // same timestamp to test _id tie-breaker
      },
      {
        userId: userA._id,
        gatewayPaymentId: "GP_4",
        invoiceNumber: "INV-4",
        mode: "COD",
        amountPaise: 30000,
        status: "refunded",
        createdAt: new Date(base + 3000),
      },
    ]);

    // Filter by status & mode
    const filtered = await request(app)
      .get("/transactions?status=success&mode=UPI")
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(filtered.body.items).toHaveLength(1);
    expect(filtered.body.items[0].invoiceNumber).toBe("INV-2");

    // Sort by amount asc with cursor pagination limit=2
    const page1 = await request(app)
      .get("/transactions?sortBy=amountPaise&sortDir=asc&limit=2")
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(page1.body.items.map((i) => i.invoiceNumber)).toEqual(["INV-4", "INV-1"]);
    expect(page1.body.hasMore).toBe(true);

    const page2 = await request(app)
      .get(
        `/transactions?sortBy=amountPaise&sortDir=asc&limit=2&cursor=${encodeURIComponent(
          page1.body.nextCursor
        )}`
      )
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(page2.body.items.map((i) => i.invoiceNumber)).toEqual(["INV-3", "INV-2"]);
    expect(page2.body.hasMore).toBe(false);
  });

  test("refuses another user's PDF receipt & audit log, and generates valid PDF for owner", async () => {
    const product = await Product.create({
      name: "Receipt Shirt",
      brand: "Roadster",
      price: 799,
      category: "Men",
      sizes: ["L"],
      stock: 5,
      isActive: true,
    });

    await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "tx-bag-1")
      .send({ productId: String(product._id), size: "L", quantity: 1 })
      .expect(200);

    const chk = await request(app)
      .post("/bag/checkout")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "tx-chk-1")
      .send({ shippingAddress: "123 Street, Mumbai", paymentMethod: "CARD" })
      .expect(201);

    const txId = chk.body.transaction._id;

    // Another user is refused
    await request(app)
      .get(`/transactions/${txId}/receipt.pdf`)
      .set("Authorization", `Bearer ${tokenB}`)
      .expect(403);
    await request(app)
      .get(`/transactions/${txId}/audit`)
      .set("Authorization", `Bearer ${tokenB}`)
      .expect(403);

    // Owner gets audit trail & valid PDF receipt
    const auditRes = await request(app)
      .get(`/transactions/${txId}/audit`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(auditRes.body.auditLogs.length).toBeGreaterThanOrEqual(2);

    const pdfRes = await request(app)
      .get(`/transactions/${txId}/receipt.pdf`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfRes.body.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  });

  test("streams 10,050+ CSV rows safely with formula injection protection", async () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+123")).toBe("'+123");
    expect(escapeCsvCell("hello, \"world\"")).toBe('"hello, ""world"""');

    const batch = [];
    const now = Date.now();
    const ownerObjectId = new mongoose.Types.ObjectId(userA._id);
    for (let i = 0; i < 10050; i++) {
      batch.push({
        userId: ownerObjectId,
        gatewayPaymentId: `GP_BULK_${i}`,
        invoiceNumber: i === 0 ? "=INV-0" : `INV-BULK-${i}`,
        mode: i % 2 === 0 ? "CARD" : "UPI",
        amountPaise: 50000 + i,
        status: "success",
        createdAt: new Date(now - i * 1000),
      });
    }
    await Transaction.collection.insertMany(batch);

    const start = Date.now();
    const csvRes = await request(app)
      .get("/transactions/export.csv")
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    const elapsed = Date.now() - start;

    expect(csvRes.headers["content-type"]).toContain("text/csv");
    const lines = csvRes.text.trim().split("\n");
    expect(lines.length).toBe(10051); // 1 header + 10,050 rows
    expect(csvRes.text).toContain("'=INV-0");
    expect(elapsed).toBeLessThan(10000);
  });
});
