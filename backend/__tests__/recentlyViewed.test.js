const request = require("supertest");
const { createApp } = require("../app");
const Product = require("../models/Product");
const RecentlyViewed = require("../models/RecentlyViewed");
const { startTestDb, clearTestDb, stopTestDb } = require("./testHelper");

const app = createApp();

describe("Task B: Hybrid Recently Viewed API", () => {
  let token;
  let userId;
  let products = [];

  beforeAll(async () => {
    await startTestDb();
    await RecentlyViewed.syncIndexes();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    const signupRes = await request(app).post("/user/signup").send({
      fullName: "Test User",
      email: "rv@example.com",
      password: "Password123!",
    });
    token = signupRes.body.token;
    userId = signupRes.body.user._id;

    const docs = [];
    for (let i = 1; i <= 25; i++) {
      docs.push({
        name: `Product ${i}`,
        brand: "Roadster",
        price: 500 + i,
        category: "Men",
        stock: 10,
        isActive: true,
        images: ["https://example.com/p.jpg"],
      });
    }
    products = await Product.insertMany(docs);
  });

  test("rejects unauthenticated requests with consistent error shape", async () => {
    const res = await request(app).get("/recently-viewed");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
      },
    });
  });

  test("deduplicates repeated views of the same product", async () => {
    const t1 = new Date(Date.now() - 60_000).toISOString();
    const t2 = new Date(Date.now() - 10_000).toISOString();

    await request(app)
      .post("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[0]._id), viewedAt: t1 })
      .expect(200);

    const res = await request(app)
      .post("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[0]._id), viewedAt: t2 })
      .expect(200);

    expect(res.body.items).toHaveLength(1);
    expect(new Date(res.body.items[0].viewedAt).toISOString()).toBe(t2);
  });

  test("21st item trims the user list to the newest 20", async () => {
    const base = Date.now() - 100_000;
    for (let i = 0; i < 21; i++) {
      await request(app)
        .post("/recently-viewed")
        .set("Authorization", `Bearer ${token}`)
        .send({
          productId: String(products[i]._id),
          viewedAt: new Date(base + i * 1000).toISOString(),
        })
        .expect(200);
    }

    const res = await request(app)
      .get("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(res.body.items).toHaveLength(20);
    // Oldest product (index 0) must have been trimmed; newest (index 20) is first
    const ids = res.body.items.map((item) => String(item.productId));
    expect(ids[0]).toBe(String(products[20]._id));
    expect(ids).not.toContain(String(products[0]._id));
  });

  test("out-of-order events never overwrite a newer timestamp ($max)", async () => {
    const newer = new Date(Date.now() - 5_000).toISOString();
    const older = new Date(Date.now() - 120_000).toISOString();

    await request(app)
      .post("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[0]._id), viewedAt: newer })
      .expect(200);

    const res = await request(app)
      .post("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[0]._id), viewedAt: older })
      .expect(200);

    expect(new Date(res.body.items[0].viewedAt).toISOString()).toBe(newer);
  });

  test("clamps future timestamps to server time", async () => {
    const farFuture = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    const beforeCall = Date.now();

    const res = await request(app)
      .post("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[0]._id), viewedAt: farFuture })
      .expect(200);

    const afterCall = Date.now();
    const storedTs = new Date(res.body.items[0].viewedAt).getTime();
    expect(storedTs).toBeGreaterThanOrEqual(beforeCall - 1000);
    expect(storedTs).toBeLessThanOrEqual(afterCall + 1000);
  });

  test("merge is idempotent when called twice and unions by latest timestamp", async () => {
    const tOlder = new Date(Date.now() - 60_000).toISOString();
    const tNewer = new Date(Date.now() - 5_000).toISOString();

    await request(app)
      .post("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[0]._id), viewedAt: tOlder })
      .expect(200);

    const mergePayload = {
      items: [
        { productId: String(products[0]._id), viewedAt: tNewer },
        { productId: String(products[1]._id), viewedAt: tOlder },
      ],
    };

    const first = await request(app)
      .post("/recently-viewed/merge")
      .set("Authorization", `Bearer ${token}`)
      .send(mergePayload)
      .expect(200);

    const second = await request(app)
      .post("/recently-viewed/merge")
      .set("Authorization", `Bearer ${token}`)
      .send(mergePayload)
      .expect(200);

    expect(first.body.merged).toBe(true);
    expect(second.body.items).toHaveLength(2);
    expect(String(second.body.items[0].productId)).toBe(String(products[0]._id));
    expect(new Date(second.body.items[0].viewedAt).toISOString()).toBe(tNewer);
  });

  test("handles two devices writing concurrently without errors", async () => {
    const pid = String(products[2]._id);
    const tDeviceA = new Date(Date.now() - 30_000).toISOString();
    const tDeviceB = new Date(Date.now() - 2_000).toISOString();

    const [resA, resB] = await Promise.all([
      request(app)
        .post("/recently-viewed")
        .set("Authorization", `Bearer ${token}`)
        .send({ productId: pid, viewedAt: tDeviceA }),
      request(app)
        .post("/recently-viewed")
        .set("Authorization", `Bearer ${token}`)
        .send({ productId: pid, viewedAt: tDeviceB }),
    ]);

    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);

    const count = await RecentlyViewed.countDocuments({ userId, productId: pid });
    expect(count).toBe(1);

    const finalList = await request(app)
      .get("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(new Date(finalList.body.items[0].viewedAt).toISOString()).toBe(tDeviceB);
  });

  test("hides unavailable (inactive) products", async () => {
    await request(app)
      .post("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[3]._id) })
      .expect(200);

    await Product.updateOne({ _id: products[3]._id }, { isActive: false });

    const res = await request(app)
      .get("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(res.body.items).toHaveLength(0);
  });
});
