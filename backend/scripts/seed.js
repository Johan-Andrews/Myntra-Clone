const path = require("path");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { env } = require("../config/env");
const User = require("../models/User");
const Category = require("../models/Category");
const Product = require("../models/Product");
const Wishlist = require("../models/Wishlist");
const BrowsingHistory = require("../models/BrowsingHistory");
const Transaction = require("../models/Transaction");
const AuditLog = require("../models/AuditLog");

const SAMPLE_IMAGES = [
  "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=500&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1523205771623-e0faa4d2813d?w=500&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?w=500&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=500&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=500&auto=format&fit=crop",
];

const CATEGORIES_SPEC = [
  {
    name: "Men",
    subcategory: ["T-Shirts", "Shirts", "Jeans", "Jackets", "Activewear"],
    image: "https://images.unsplash.com/photo-1617137968427-85924c800a22?w=500&auto=format&fit=crop",
  },
  {
    name: "Women",
    subcategory: ["Dresses", "Tops", "Ethnic Wear", "Western Wear", "Activewear"],
    image: "https://images.unsplash.com/photo-1618244972963-dbad0c4abf18?w=500&auto=format&fit=crop",
  },
  {
    name: "Kids",
    subcategory: ["Boys Clothing", "Girls Clothing", "Infants", "Toys", "School Essentials"],
    image: "https://images.unsplash.com/photo-1622290291468-a28f7a7dc6a8?w=500&auto=format&fit=crop",
  },
  {
    name: "Beauty",
    subcategory: ["Makeup", "Skincare", "Haircare", "Fragrances", "Personal Care"],
    image: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=500&auto=format&fit=crop",
  },
];

async function seedDatabase(uriOverride) {
  let replSet = null;
  const useMemory = process.argv.includes("--memory");
  const uri = uriOverride || env.MONGO_URI || process.env.MONGO_URI;

  if (useMemory || !uri) {
    if (!useMemory && !uri) {
      console.log("MONGO_URI not set; running seed verification with --memory replica set.");
    }
    if (!process.env.MONGOMS_DOWNLOAD_DIR) {
      process.env.MONGOMS_DOWNLOAD_DIR = path.resolve(
        __dirname,
        "../node_modules/.cache/mongodb-memory-server"
      );
    }
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
    await mongoose.connect(replSet.getUri());
  } else {
    await mongoose.connect(uri);
  }

  try {
    await Promise.all([
      User.syncIndexes(),
      Product.syncIndexes(),
      Wishlist.syncIndexes(),
      BrowsingHistory.syncIndexes(),
      Transaction.syncIndexes(),
    ]);

    const passwordHash = await bcrypt.hash("DemoPass123!", 10);
    const demoUser = await User.findOneAndUpdate(
      { email: "demo@myntra.local" },
      {
        $setOnInsert: {
          fullName: "Demo Shopper",
          email: "demo@myntra.local",
          password: passwordHash,
        },
      },
      { upsert: true, new: true }
    );

    const peerUser = await User.findOneAndUpdate(
      { email: "peer@myntra.local" },
      {
        $setOnInsert: {
          fullName: "Peer Shopper",
          email: "peer@myntra.local",
          password: passwordHash,
        },
      },
      { upsert: true, new: true }
    );

    // Seed 24 products across 4 categories if fewer than 24 exist
    let products = await Product.find({}).lean();
    if (products.length < 24) {
      const brands = ["Roadster", "Levis", "ONLY", "Nike", "HRX", "H&M"];
      const productBatch = [];
      for (let i = 0; i < 24; i++) {
        const cat = CATEGORIES_SPEC[i % CATEGORIES_SPEC.length];
        const sub = cat.subcategory[i % cat.subcategory.length];
        const views = 20 + ((i * 7) % 100);
        const wishlists = 3 + (i % 15);
        const purchases = 2 + (i % 10);
        productBatch.push({
          name: `${sub} Style ${i + 1}`,
          brand: brands[i % brands.length],
          price: 499 + (i % 8) * 350,
          discount: `${20 + (i % 5) * 10}% OFF`,
          description: `Premium ${sub.toLowerCase()} from ${brands[i % brands.length]} crafted for everyday comfort.`,
          sizes: cat.name === "Beauty" ? ["50ml", "100ml"] : ["S", "M", "L", "XL"],
          images: [SAMPLE_IMAGES[i % SAMPLE_IMAGES.length]],
          category: cat.name,
          subcategory: sub,
          stock: 30,
          isActive: true,
          viewsCount: views,
          wishlistCount: wishlists,
          purchaseCount: purchases,
          popularityScore: views + wishlists * 3 + purchases * 5,
        });
      }
      products = await Product.insertMany(productBatch);
    }

    for (const catSpec of CATEGORIES_SPEC) {
      const matchingIds = products
        .filter((p) => p.category === catSpec.name)
        .map((p) => p._id);
      await Category.findOneAndUpdate(
        { name: catSpec.name },
        {
          $set: {
            name: catSpec.name,
            subcategory: catSpec.subcategory,
            image: catSpec.image,
            productId: matchingIds,
          },
        },
        { upsert: true }
      );
    }

    // Seed co-wishlisted products and browsing history
    for (let i = 0; i < 5; i++) {
      await Wishlist.updateOne(
        { userId: demoUser._id, productId: products[i]._id },
        { $setOnInsert: { userId: demoUser._id, productId: products[i]._id } },
        { upsert: true }
      );
      await Wishlist.updateOne(
        { userId: peerUser._id, productId: products[i]._id },
        { $setOnInsert: { userId: peerUser._id, productId: products[i]._id } },
        { upsert: true }
      );
      await BrowsingHistory.updateOne(
        { userId: demoUser._id, productId: products[i + 5]._id },
        {
          $setOnInsert: {
            userId: demoUser._id,
            productId: products[i + 5]._id,
            category: products[i + 5].category,
            viewedAt: new Date(Date.now() - i * 3600_000),
            expiresAt: new Date(Date.now() + 90 * 86400_000),
          },
        },
        { upsert: true }
      );
    }

    // Seed 10,050 transactions for demo@myntra.local
    const existingTxCount = await Transaction.countDocuments({ userId: demoUser._id });
    const targetTxCount = 10050;
    if (existingTxCount < targetTxCount) {
      const modes = ["CARD", "UPI", "COD", "NETBANKING", "WALLET"];
      const statuses = ["success", "success", "success", "pending", "failed", "refunded"];
      const toInsert = targetTxCount - existingTxCount;
      const now = Date.now();
      const batchSize = 2000;

      for (let offset = 0; offset < toInsert; offset += batchSize) {
        const count = Math.min(batchSize, toInsert - offset);
        const docs = [];
        for (let j = 0; j < count; j++) {
          const seq = existingTxCount + offset + j + 1;
          docs.push({
            userId: demoUser._id,
            orderId: null,
            gatewayPaymentId: `SEEDPAY_${seq}_${now}`,
            invoiceNumber: `INV-SEED-${String(seq).padStart(6, "0")}`,
            mode: modes[seq % modes.length],
            amountPaise: 49900 + (seq % 20) * 15000,
            status: statuses[seq % statuses.length],
            createdAt: new Date(now - seq * 60_000),
          });
        }
        await Transaction.collection.insertMany(docs, { ordered: false });
      }

      const sampleTxs = await Transaction.find({ userId: demoUser._id }).limit(10).lean();
      const existingAudits = await AuditLog.countDocuments({});
      if (existingAudits === 0 && sampleTxs.length > 0) {
        await AuditLog.insertMany(
          sampleTxs.map((tx) => ({
            transactionId: tx._id,
            event: "created",
            fromStatus: null,
            toStatus: tx.status,
            actor: "seed",
            timestamp: tx.createdAt,
            metadata: { seeded: true },
          }))
        );
      }
    }

    const totalTx = await Transaction.countDocuments({ userId: demoUser._id });
    console.log(
      JSON.stringify({
        seeded: true,
        demoUser: demoUser.email,
        products: await Product.countDocuments({}),
        categories: await Category.countDocuments({}),
        transactionsForDemoUser: totalTx,
      })
    );
  } finally {
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  }
}

if (require.main === module) {
  seedDatabase().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
}

module.exports = { seedDatabase };
