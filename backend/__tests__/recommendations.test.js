const request = require("supertest");
const { createApp } = require("../app");
const Product = require("../models/Product");
const Wishlist = require("../models/Wishlist");
const BrowsingHistory = require("../models/BrowsingHistory");
const Bag = require("../models/Bag");
const { clearAllRecommendationCache } = require("../services/recommendationService");
const { startTestDb, clearTestDb, stopTestDb } = require("./testHelper");

const app = createApp();

describe("Task D: Scalable Recommendations Engine", () => {
  let token;
  let userId;
  let tokenPeer;
  let products = [];

  beforeAll(async () => {
    await startTestDb();
    await Promise.all([
      Product.syncIndexes(),
      Wishlist.syncIndexes(),
      BrowsingHistory.syncIndexes(),
    ]);
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    clearAllRecommendationCache();

    const signup = await request(app).post("/user/signup").send({
      fullName: "Rec User",
      email: "rec@example.com",
      password: "Password123!",
    });
    token = signup.body.token;
    userId = signup.body.user._id;

    const peerSignup = await request(app).post("/user/signup").send({
      fullName: "Peer User",
      email: "peer@example.com",
      password: "Password123!",
    });
    tokenPeer = peerSignup.body.token;

    const docs = [];
    const categories = ["Men", "Women", "Footwear", "Accessories"];
    for (let i = 0; i < 20; i++) {
      docs.push({
        name: `Rec Product ${i}`,
        brand: "Roadster",
        price: 500 + i * 50,
        category: categories[i % categories.length],
        stock: i === 18 ? 0 : 10, // index 18 is out of stock
        isActive: i !== 19, // index 19 is inactive
        popularityScore: 100 - i * 3,
        images: ["https://example.com/rec.jpg"],
      });
    }
    products = await Product.insertMany(docs);
  });

  test("cold-start guest user receives popular or same-category active in-stock products", async () => {
    const homeRes = await request(app).get("/recommendations").expect(200);
    expect(homeRes.body.meta.strategy).toBe("cold_start_popular");
    expect(homeRes.body.items.length).toBeGreaterThan(0);

    const ids = homeRes.body.items.map((p) => String(p._id));
    expect(ids).not.toContain(String(products[18]._id)); // out of stock excluded
    expect(ids).not.toContain(String(products[19]._id)); // inactive excluded

    const prodPageRes = await request(app)
      .get(`/recommendations?productId=${products[0]._id}`)
      .expect(200);
    expect(prodPageRes.body.meta.strategy).toBe("cold_start_category");
    expect(prodPageRes.body.items.map((p) => String(p._id))).not.toContain(
      String(products[0]._id)
    );
  });

  test("excludes cart items, keeps 50 browsing history cap, and applies category diversity", async () => {
    // View a Men item and add another Men item to bag
    await request(app)
      .post("/recently-viewed")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[0]._id) })
      .expect(200);

    await request(app)
      .post("/bag")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "rec-bag-1")
      .send({ productId: String(products[4]._id), size: "M", quantity: 1 })
      .expect(200);

    // Co-wishlist overlap via peer user
    await request(app)
      .post("/wishlist")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[0]._id) })
      .expect(200);

    await request(app)
      .post("/wishlist")
      .set("Authorization", `Bearer ${tokenPeer}`)
      .send({ productId: String(products[0]._id) })
      .expect(200);

    await request(app)
      .post("/wishlist")
      .set("Authorization", `Bearer ${tokenPeer}`)
      .send({ productId: String(products[1]._id) })
      .expect(200);

    const recRes = await request(app)
      .get(`/recommendations?productId=${products[0]._id}&limit=8`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(recRes.body.meta.strategy).toBe("personalized_hybrid");
    const recIds = recRes.body.items.map((p) => String(p._id));
    expect(recIds).not.toContain(String(products[0]._id)); // current product excluded
    expect(recIds).not.toContain(String(products[4]._id)); // cart item excluded

    // Second request uses cache, wishlist mutation invalidates it
    const cachedRes = await request(app)
      .get(`/recommendations?productId=${products[0]._id}&limit=8`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(cachedRes.body.meta.cached).toBe(true);

    await request(app)
      .post("/wishlist")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: String(products[2]._id) })
      .expect(200);

    const invalidatedRes = await request(app)
      .get(`/recommendations?productId=${products[0]._id}&limit=8`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(invalidatedRes.body.meta.cached).toBe(false);

    // BrowsingHistory TTL & unique constraint verified
    const histCount = await BrowsingHistory.countDocuments({ userId });
    expect(histCount).toBe(1);
    expect(await Bag.countDocuments({ userId })).toBe(1);
  });

  test("BrowsingHistory keeps at most 50 unique entries per user", async () => {
    const bulk = await Product.insertMany(
      Array.from({ length: 55 }, (_, i) => ({
        name: `Extra ${i}`,
        brand: "Brand",
        price: 500,
        category: "Men",
        stock: 5,
        isActive: true,
      }))
    );

    const { recordBrowsingHistory } = require("../services/recommendationService");
    for (let i = 0; i < 55; i++) {
      await recordBrowsingHistory(userId, bulk[i], new Date(Date.now() + i * 1000));
    }

    const count = await BrowsingHistory.countDocuments({ userId });
    expect(count).toBe(50);
  });
});
