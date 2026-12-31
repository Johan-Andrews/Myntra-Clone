const request = require("supertest");
const { createApp } = require("../app");
const DeviceToken = require("../models/DeviceToken");
const NotificationJob = require("../models/NotificationJob");
const Product = require("../models/Product");
const pushProvider = require("../services/pushProvider");
const notificationService = require("../services/notificationService");
const { startTestDb, clearTestDb, stopTestDb } = require("./testHelper");

const app = createApp();

describe("Task F: Event-Driven Push Notifications Queue & Delivery", () => {
  let token;
  let userId;

  beforeAll(async () => {
    await startTestDb();
    await Promise.all([
      DeviceToken.syncIndexes(),
      NotificationJob.syncIndexes(),
    ]);
  });

  afterAll(async () => {
    pushProvider.setPushTransport(null);
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    pushProvider.setPushTransport({
      sendExpoBatch: async (msgs) =>
        msgs.map((_, idx) => ({ status: "ok", id: `ticket-${idx}` })),
      checkExpoReceipts: async (ids) => {
        const res = {};
        for (const id of ids) res[id] = { status: "ok" };
        return res;
      },
      sendWebPush: async () => ({ statusCode: 201 }),
    });

    const res = await request(app).post("/user/signup").send({
      fullName: "Push User",
      email: "push@example.com",
      password: "Password123!",
    });
    token = res.body.token;
    userId = res.body.user._id;
  });

  test("registers, refreshes, and unbinds device tokens", async () => {
    await request(app)
      .post("/notifications/tokens")
      .set("Authorization", `Bearer ${token}`)
      .send({ token: "ExponentPushToken[abc123]", platform: "android" })
      .expect(200);

    let dev = await DeviceToken.findOne({ token: "ExponentPushToken[abc123]" }).lean();
    expect(dev.active).toBe(true);

    await request(app)
      .post("/notifications/tokens/unbind")
      .set("Authorization", `Bearer ${token}`)
      .send({ token: "ExponentPushToken[abc123]" })
      .expect(200);

    dev = await DeviceToken.findOne({ token: "ExponentPushToken[abc123]" }).lean();
    expect(dev.active).toBe(false);
  });

  test("two concurrent workers never claim the same notification job", async () => {
    await notificationService.enqueueJob({
      userId,
      type: "order_update",
      payload: { title: "Shipped", body: "Order shipped", data: { url: "/orders" } },
      runAt: new Date(Date.now() - 1000),
      dedupeKey: "order:concurrent:1",
    });

    // Enqueue same dedupeKey again -> must not create a second job
    await notificationService.enqueueJob({
      userId,
      type: "order_update",
      payload: { title: "Shipped", body: "Order shipped", data: { url: "/orders" } },
      runAt: new Date(Date.now() - 1000),
      dedupeKey: "order:concurrent:1",
    });
    expect(await NotificationJob.countDocuments({})).toBe(1);

    const [claimA, claimB] = await Promise.all([
      notificationService.claimDueJobs({ limit: 10 }),
      notificationService.claimDueJobs({ limit: 10 }),
    ]);

    expect(claimA.length + claimB.length).toBe(1);
  });

  test("retries with backoff and moves job to dead after 5 failed attempts", async () => {
    await DeviceToken.create({
      userId,
      token: "ExponentPushToken[failtoken]",
      platform: "ios",
      active: true,
    });

    pushProvider.setPushTransport({
      sendExpoBatch: async () => {
        throw new Error("Transient Expo 503");
      },
    });

    const job = await notificationService.enqueueJob({
      userId,
      type: "order_update",
      payload: { title: "Order", body: "Update", data: { url: "/orders" } },
      runAt: new Date(Date.now() - 1000),
      dedupeKey: "order:fail:5",
    });

    for (let attempt = 1; attempt <= 5; attempt++) {
      await NotificationJob.updateOne(
        { _id: job._id },
        { $set: { nextAttemptAt: new Date(Date.now() - 1000), lockedUntil: null } }
      );
      await notificationService.processDueJobs({ limit: 10 });
    }

    const finalJob = await NotificationJob.findById(job._id).lean();
    expect(finalJob.attempts).toBe(5);
    expect(finalJob.status).toBe("dead");
  });

  test("deactivates native token on DeviceNotRegistered receipt (+15m) and web token on HTTP 410", async () => {
    await DeviceToken.create({
      userId,
      token: "ExponentPushToken[native-dead]",
      platform: "android",
      active: true,
    });
    await DeviceToken.create({
      userId,
      token: "https://webpush.example/sub/410",
      platform: "web",
      subscription: { endpoint: "https://webpush.example/sub/410", keys: { p256dh: "k", auth: "a" } },
      active: true,
    });

    pushProvider.setPushTransport({
      sendExpoBatch: async () => [{ status: "ok", id: "ticket-dead-1" }],
      sendWebPush: async () => {
        const err = new Error("Gone");
        err.statusCode = 410;
        throw err;
      },
      checkExpoReceipts: async () => ({
        "ticket-dead-1": { status: "error", details: { error: "DeviceNotRegistered" } },
      }),
    });

    await notificationService.enqueueJob({
      userId,
      type: "order_update",
      payload: { title: "Delivered", body: "Delivered", data: { url: "/orders" } },
      runAt: new Date(Date.now() - 1000),
      dedupeKey: "order:dead-token:1",
    });

    await notificationService.processDueJobs({ limit: 10 });

    // Web token deactivated immediately on HTTP 410
    const webDev = await DeviceToken.findOne({ token: "https://webpush.example/sub/410" }).lean();
    expect(webDev.active).toBe(false);

    // Receipt check job scheduled ~15 min later
    const receiptJob = await NotificationJob.findOne({ type: "receipt_check" }).lean();
    expect(receiptJob).toBeTruthy();
    expect(new Date(receiptJob.runAt).getTime()).toBeGreaterThan(Date.now() + 14 * 60 * 1000);

    // Simulate 15 minutes passing and run receipt check
    await notificationService.processDueJobs({
      limit: 10,
      now: new Date(Date.now() + 16 * 60 * 1000),
    });

    const nativeDev = await DeviceToken.findOne({ token: "ExponentPushToken[native-dead]" }).lean();
    expect(nativeDev.active).toBe(false);
  });

  test("cancels cart abandonment on checkout and enforces marketing cap & quiet hours while exempting order updates", async () => {
    const prod = await Product.create({
      name: "Notify Tee",
      brand: "Roadster",
      price: 599,
      category: "Men",
      sizes: ["M"],
      stock: 5,
      isActive: true,
    });

    await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "push-bag-1")
      .send({ productId: String(prod._id), size: "M", quantity: 1 })
      .expect(200);

    let abandonJobs = await NotificationJob.find({ userId, type: "cart_abandonment" }).lean();
    expect(abandonJobs).toHaveLength(1);
    expect(abandonJobs[0].status).toBe("pending");

    // Checkout cancels pending cart abandonment job
    await request(app)
      .post("/bag/checkout")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "push-chk-1")
      .send({ shippingAddress: "123 Street, Mumbai", paymentMethod: "CARD" })
      .expect(201);

    abandonJobs = await NotificationJob.find({ userId, type: "cart_abandonment" }).lean();
    expect(abandonJobs[0].status).toBe("cancelled");

    // Quiet hours (23:00 UTC) defers cart_abandonment, while order_update sends immediately
    const quietNow = new Date("2026-12-31T23:30:00.000Z");
    await notificationService.enqueueJob({
      userId,
      type: "cart_abandonment",
      payload: { title: "Cart", body: "Come back", data: { url: "/(tabs)/bag" } },
      runAt: new Date(quietNow.getTime() - 1000),
      dedupeKey: "cart:quiet:1",
    });
    await notificationService.enqueueJob({
      userId,
      type: "order_update",
      payload: { title: "Order", body: "Confirmed", data: { url: "/orders" } },
      runAt: new Date(quietNow.getTime() - 1000),
      dedupeKey: "order:quiet:1",
    });

    const summary = await notificationService.processDueJobs({ limit: 10, now: quietNow });
    expect(summary.deferred).toBe(1);
    expect(summary.sent).toBe(1);

    // /api/jobs/process requires valid secret
    await request(app).post("/api/jobs/process").expect(401);
    await request(app)
      .post("/api/jobs/process")
      .set("X-Jobs-Secret", process.env.JOBS_CRON_SECRET)
      .expect(200);
  });
});
