const { Expo } = require("expo-server-sdk");
const webpush = require("web-push");
const { env } = require("../config/env");

let expoClient = null;
function getExpoClient() {
  if (!expoClient) {
    expoClient = new Expo(
      env.EXPO_ACCESS_TOKEN ? { accessToken: env.EXPO_ACCESS_TOKEN } : {}
    );
  }
  return expoClient;
}

let vapidConfigured = false;
function ensureVapidConfigured() {
  if (!vapidConfigured && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
    vapidConfigured = true;
  }
  return vapidConfigured;
}

let customTransport = null;
function setPushTransport(transport) {
  customTransport = transport;
}

async function sendExpoBatch(messages) {
  if (customTransport?.sendExpoBatch) {
    return customTransport.sendExpoBatch(messages);
  }

  const expo = getExpoClient();
  const validMessages = messages.filter((m) => Expo.isExpoPushToken(m.to));
  if (validMessages.length === 0) {
    return [];
  }

  const chunks = expo.chunkPushNotifications(validMessages);
  const tickets = [];
  for (const chunk of chunks) {
    const chunkTickets = await expo.sendPushNotificationsAsync(chunk);
    tickets.push(...chunkTickets);
  }
  return tickets;
}

async function checkExpoReceipts(ticketIds) {
  if (customTransport?.checkExpoReceipts) {
    return customTransport.checkExpoReceipts(ticketIds);
  }
  const expo = getExpoClient();
  const chunks = expo.chunkPushNotificationReceiptIds(ticketIds);
  const receipts = {};
  for (const chunk of chunks) {
    const res = await expo.getPushNotificationReceiptsAsync(chunk);
    Object.assign(receipts, res);
  }
  return receipts;
}

async function sendWebPush(subscription, payload) {
  if (customTransport?.sendWebPush) {
    return customTransport.sendWebPush(subscription, payload);
  }
  if (!ensureVapidConfigured()) {
    return { skipped: true, reason: "VAPID keys not configured" };
  }
  return webpush.sendNotification(subscription, JSON.stringify(payload));
}

module.exports = {
  sendExpoBatch,
  checkExpoReceipts,
  sendWebPush,
  setPushTransport,
};
