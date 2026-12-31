const transactionService = require("../services/transactionService");
const { unauthorized } = require("../utils/errors");

async function list(req, res, next) {
  try {
    const result = await transactionService.listTransactions(req.user._id, req.query);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function webhook(req, res, next) {
  try {
    const sig = req.headers["x-payment-signature"];
    const result = await transactionService.processWebhook(req.rawBody, sig, req.body);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function audit(req, res, next) {
  try {
    const result = await transactionService.getTransactionAudit(req.user._id, req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function exportCsv(req, res, next) {
  try {
    await transactionService.streamTransactionsCsv(req.user._id, req.query, res);
  } catch (err) {
    return next(err);
  }
}

async function createReceiptLink(req, res, next) {
  try {
    await transactionService.getTransactionAudit(req.user._id, req.params.id);
    const dlToken = transactionService.createReceiptDownloadToken(req.user._id, req.params.id);
    return res.status(200).json({ dlToken });
  } catch (err) {
    return next(err);
  }
}

async function receiptPdf(req, res, next) {
  try {
    let userId = req.user?._id;
    if (!userId && req.query.dlToken) {
      userId = transactionService.verifyReceiptDownloadToken(req.query.dlToken, req.params.id);
    }
    if (!userId) {
      return next(unauthorized("Authentication required for receipt download"));
    }
    await transactionService.streamTransactionReceiptPdf(userId, req.params.id, res);
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, webhook, audit, exportCsv, receiptPdf, createReceiptLink };
