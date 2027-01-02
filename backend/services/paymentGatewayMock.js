const crypto = require("crypto");
const { env } = require("../config/env");

/**
 * Clearly labelled HMAC-SHA256 signed mock payment gateway.
 * Used for test/demo checkout confirmation and verifiable webhook testing without paid gateway keys.
 */
function signWebhookPayload(rawPayloadBufferOrString, secret = process.env.PAYMENT_WEBHOOK_SECRET || env.PAYMENT_WEBHOOK_SECRET) {
  const payload = Buffer.isBuffer(rawPayloadBufferOrString)
    ? rawPayloadBufferOrString
    : Buffer.from(String(rawPayloadBufferOrString), "utf8");
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

function verifyWebhookSignature(rawBody, signatureHeader, secret = process.env.PAYMENT_WEBHOOK_SECRET || env.PAYMENT_WEBHOOK_SECRET) {
  if (!rawBody || !signatureHeader || !secret) {
    return false;
  }
  const provided = String(signatureHeader).replace(/^sha256=/i, "").trim();
  const expected = signWebhookPayload(rawBody, secret);

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function generateGatewayPaymentId() {
  return `MOCKPAY_${Date.now()}_${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function generateInvoiceNumber() {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return `INV-${ym}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

module.exports = {
  signWebhookPayload,
  verifyWebhookSignature,
  generateGatewayPaymentId,
  generateInvoiceNumber,
};
