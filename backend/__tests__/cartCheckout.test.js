const request = require("supertest");
const { createApp } = require("../app");
const Bag = require("../models/Bag");
const Order = require("../models/Order");
const Product = require("../models/Product");
const IdempotencyKey = require("../models/IdempotencyKey");
const { startTestDb, clearTestDb, stopTestDb } = require("./testHelper");

const app = createApp();

describe("Task C: Concurrency-Safe Cart & Transactional Checkout", () => {
  let tokenA;
  let userA;
  let tokenB;
  let product1;
  let product2;

  beforeAll(async () => {
    await startTestDb();
    await Promise.all([Bag.syncIndexes(), IdempotencyKey.syncIndexes()]);
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    const resA = await request(app).post("/user/signup").send({
      fullName: "Buyer A",
      email: "buyera@example.com",
      password: "Password123!",
    });
    tokenA = resA.body.token;
    userA = resA.body.user;

    const resB = await request(app).post("/user/signup").send({
      fullName: "Buyer B",
      email: "buyerb@example.com",
      password: "Password123!",
    });
    tokenB = resB.body.token;

    product1 = await Product.create({
      name: "Classic Tee",
      brand: "Roadster",
      price: 500,
      category: "Men",
      sizes: ["S", "M", "L"],
      stock: 5,
      isActive: true,
    });

    product2 = await Product.create({
      name: "Limited Jacket",
      brand: "Levis",
      price: 1500,
      category: "Men",
      sizes: ["M"],
      stock: 1,
      isActive: true,
    });
  });

  test("parallel adds with the same Idempotency-Key do not double quantity", async () => {
    const key = "add-key-001";
    const [r1, r2] = await Promise.all([
      request(app)
        .post("/bag")
        .set("Authorization", `Bearer ${tokenA}`)
        .set("Idempotency-Key", key)
        .send({ productId: String(product1._id), size: "M", quantity: 1 }),
      request(app)
        .post("/bag")
        .set("Authorization", `Bearer ${tokenA}`)
        .set("Idempotency-Key", key)
        .send({ productId: String(product1._id), size: "M", quantity: 1 }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses[0]).toBe(200);
    expect([200, 409]).toContain(statuses[1]);

    const cartRes = await request(app)
      .get("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(cartRes.body.activeItems).toHaveLength(1);
    expect(cartRes.body.activeItems[0].quantity).toBe(1);
  });

  test("parallel updates to one item enforce optimistic locking (409 with latestItem)", async () => {
    const added = await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "add-opt-1")
      .send({ productId: String(product1._id), size: "L", quantity: 1 })
      .expect(200);

    const itemId = added.body._id;
    const version = added.body.version;

    const [u1, u2] = await Promise.all([
      request(app)
        .patch(`/bag/${itemId}/quantity`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ quantity: 2, version }),
      request(app)
        .patch(`/bag/${itemId}/quantity`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ quantity: 3, version }),
    ]);

    const success = [u1, u2].find((r) => r.status === 200);
    const conflict = [u1, u2].find((r) => r.status === 409);

    expect(success).toBeDefined();
    expect(conflict).toBeDefined();
    expect(conflict.body.error.code).toBe("VERSION_CONFLICT");
    expect(conflict.body.error.details.latestItem.version).toBe(2);
  });

  test("two buyers competing for the last unit: exactly one succeeds", async () => {
    await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "race-a")
      .send({ productId: String(product2._id), size: "M", quantity: 1 })
      .expect(200);

    await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${tokenB}`)
      .set("Idempotency-Key", "race-b")
      .send({ productId: String(product2._id), size: "M", quantity: 1 })
      .expect(200);

    const [cA, cB] = await Promise.all([
      request(app)
        .post("/bag/checkout")
        .set("Authorization", `Bearer ${tokenA}`)
        .set("Idempotency-Key", "chk-a")
        .send({ shippingAddress: "123 Street, Mumbai", paymentMethod: "CARD" }),
      request(app)
        .post("/bag/checkout")
        .set("Authorization", `Bearer ${tokenB}`)
        .set("Idempotency-Key", "chk-b")
        .send({ shippingAddress: "456 Street, Delhi", paymentMethod: "CARD" }),
    ]);

    const statuses = [cA.status, cB.status].sort();
    expect(statuses).toEqual([201, 409]);

    const updatedProduct = await Product.findById(product2._id).lean();
    expect(updatedProduct.stock).toBe(0);
    const totalOrders = await Order.countDocuments({});
    expect(totalOrders).toBe(1);
  });

  test("double-tapped checkout with same Idempotency-Key creates only one order", async () => {
    await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "double-add")
      .send({ productId: String(product1._id), size: "S", quantity: 2 })
      .expect(200);

    const payload = { shippingAddress: "789 Road, Pune", paymentMethod: "UPI" };
    const first = await request(app)
      .post("/bag/checkout")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "double-checkout-1")
      .send(payload)
      .expect(201);

    const second = await request(app)
      .post("/bag/checkout")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "double-checkout-1")
      .send(payload)
      .expect(201);

    expect(second.body.order._id).toBe(first.body.order._id);
    expect(await Order.countDocuments({ userId: userA._id })).toBe(1);
    const refreshed = await Product.findById(product1._id).lean();
    expect(refreshed.stock).toBe(3);
  });

  test("price change blocks checkout until user confirms updated prices", async () => {
    await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "price-add")
      .send({ productId: String(product1._id), size: "M", quantity: 1 })
      .expect(200);

    await Product.updateOne({ _id: product1._id }, { price: 650 });

    const rejected = await request(app)
      .post("/bag/checkout")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "price-chk-1")
      .send({ shippingAddress: "789 Road, Pune", paymentMethod: "CARD" })
      .expect(409);

    expect(rejected.body.error.code).toBe("PRICE_CHANGED");
    expect(rejected.body.error.details.priceChanges[0]).toMatchObject({
      oldPrice: 500,
      newPrice: 650,
    });

    const confirmed = await request(app)
      .post("/bag/checkout")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "price-chk-2")
      .send({
        shippingAddress: "789 Road, Pune",
        paymentMethod: "CARD",
        confirmPriceChanges: true,
      })
      .expect(201);

    expect(confirmed.body.order.items[0].price).toBe(650);
  });

  test("discontinued product blocks checkout, saved items excluded from totals and preserved", async () => {
    const activeItem = await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "disc-1")
      .send({ productId: String(product1._id), size: "M", quantity: 1 })
      .expect(200);

    const savedItem = await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "disc-2")
      .send({ productId: String(product2._id), size: "M", quantity: 1 })
      .expect(200);

    await request(app)
      .patch(`/bag/${savedItem.body._id}/save`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ version: savedItem.body.version })
      .expect(200);

    // Totals use active items only (500 + 99 shipping + 25 tax = 624)
    const bagState = await request(app)
      .get("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(bagState.body.summary.subtotalPaise).toBe(50000);
    expect(bagState.body.savedItems).toHaveLength(1);

    // Discontinue active product -> blocks checkout
    await Product.updateOne({ _id: product1._id }, { isActive: false });

    const blockedCheckout = await request(app)
      .post("/bag/checkout")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "disc-chk")
      .send({ shippingAddress: "789 Road, Pune", paymentMethod: "CARD" })
      .expect(409);

    expect(blockedCheckout.body.error.code).toBe("BLOCKED_ITEMS");

    // Re-enable product1, test payment failure rollback restores stock, then succeed
    await Product.updateOne({ _id: product1._id }, { isActive: true });
    await request(app)
      .post("/bag/checkout")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "fail-chk")
      .send({
        shippingAddress: "789 Road, Pune",
        paymentMethod: "CARD",
        simulatePaymentFailure: true,
      })
      .expect(409);

    expect((await Product.findById(product1._id).lean()).stock).toBe(5);

    await request(app)
      .post("/bag/checkout")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "ok-chk")
      .send({ shippingAddress: "789 Road, Pune", paymentMethod: "CARD" })
      .expect(201);

    // Saved item must remain in Bag after checkout
    const postCheckoutBag = await request(app)
      .get("/bag")
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(postCheckoutBag.body.activeItems).toHaveLength(0);
    expect(postCheckoutBag.body.savedItems).toHaveLength(1);
    expect(activeItem.body._id).toBeDefined();
  });
});
