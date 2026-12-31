# Recommendation Engine Architecture ("You May Also Like")

## 1. Overview & Design Choices

The recommendation engine (`backend/services/recommendationService.js`) serves `GET /recommendations` using a bounded, fixed-query hybrid candidate-generation and scoring pipeline:

1. **Separate 50-Item TTL Browsing History (`BrowsingHistory`):**
   - Stores `{ userId, productId, category, viewedAt, expiresAt }` with a MongoDB TTL index on `expiresAt` (default 90 days via `BROWSING_HISTORY_TTL_DAYS`), unique `(userId, productId)`, and `(userId, viewedAt -1)`.
   - Capped at 50 unique entries per user (kept independent of the 20-item `RecentlyViewed` carousel).
2. **Precomputed Popularity (`Product.popularityScore`):**
   - Maintained incrementally on product views (`+1`), wishlist add/remove (`±3`), and purchases (`±5`) and populated during seeding. Never computed on-demand across the catalog at request time.
3. **Configurable Hybrid Scoring (`backend/config/recommendationWeights.js`):**
   $$\text{score} = 0.40 \cdot \text{category} + 0.25 \cdot \text{wishlistOverlap} + 0.20 \cdot \text{recencyHistory} + 0.15 \cdot \text{popularity}$$
4. **Exclusions & Category Diversity:**
   - Excludes the current `productId`, all active/saved items already in the user's cart (`Bag`), inactive (`isActive: false`), and out-of-stock (`stock <= 0`) products.
   - Deduplicates candidates across sources, caps the candidate pool at **300**, and enforces a per-category ceiling (`maxPerCategory = 4`) with fallback backfill if fewer than `limit` items remain.
5. **Cold Start Handling:**
   - **Product page guest/new user:** prioritizes active, in-stock products in the current product's category sorted by `popularityScore -1`.
   - **Home/Bag guest/new user:** returns top active, in-stock popular products.

## 2. Rejected Alternatives

- **Per-request collaborative filtering across all users:** Full user-item matrix scans do not scale past a few thousand records and break the `< 200 ms` p95 target under serverless cold/warm limits. Replaced with a bounded 100-peer co-wishlist aggregation + `$in` lookup.
- **On-the-fly popularity aggregation from `Orders`/`RecentlyViewed`:** Would trigger expensive collection scans on every request. Replaced with precomputed `popularityScore` + compound index `{ category: 1, isActive: 1, popularityScore: -1 }`.
- **N+1 product hydration per recommendation source:** Replaced with a fixed maximum of 5 database operations independent of `limit`.

## 3. Time & Space Complexity

Let $H \le 50$ be user browsing history size, $W \le 50$ user wishlist size, $C \le 300$ the capped candidate pool, and $K \le 30$ the requested output limit:
- **Database Queries:** $O(1)$ fixed query count (5 bounded indexed queries/aggregations, independent of $K$ and catalog size $N$ thanks to index scans + `.limit()`).
- **Scoring & Diversity:** $O(C \log C)$ in-memory sort over at most $300$ projected product objects ($< 1\text{ ms}$ in V8).
- **Cache Space:** Bounded LRU-evicted map (max 1,000 entries, 60s TTL), invalidated immediately on user wishlist, cart, checkout, or browsing history updates.

## 4. Measured Benchmark & `explain()` Output

Measured via `node backend/scripts/benchmark-recommendations.js`:
- **Environment:** Node `v26.13.0`, `win32`, `MongoMemoryReplSet (WiredTiger)`
- **Dataset:** `1,200` products, `50` users, `500` wishlist entries, `40` browsing history entries for target user
- **Uncached Latency (40 runs):** `p50 = 14.48 ms`, `p95 = 17.96 ms` (target `< 200 ms`)
- **Cached Latency (100 runs):** `p50 = < 0.01 ms`, `p95 = < 0.01 ms`

### Query Plan Verification (`explain("executionStats")`)
- **Product Candidate Query** (`{ category: { $in: [...] }, isActive: true, stock: { $gt: 0 } }` sorted by `{ popularityScore: -1 }`, limit 120):
  - `winningStage`: `IXSCAN`
  - `indexName`: `isActive_1_popularityScore_-1`
  - `nReturned`: `120`, `totalKeysExamined`: `218`, `totalDocsExamined`: `218`, `executionTimeMillis`: `2`
- **Browsing History Query** (`{ userId }` sorted by `{ viewedAt: -1 }`, limit 50):
  - `winningStage`: `IXSCAN`
  - `indexName`: `userId_1_viewedAt_-1`
  - `nReturned`: `40`, `totalKeysExamined`: `40`, `totalDocsExamined`: `40`, `executionTimeMillis`: `1`

## 5. Scaling Path

1. **Read Replicas & Shared Cache:** Replace per-instance in-memory TTL cache with Redis/Upstash for multi-instance Vercel Functions cache sharing.
2. **Offline Batch Embeddings:** Periodically compute item-to-item co-purchase/co-wishlist similarity tables in a background worker and store top-$M$ neighbors per `Product`.
3. **Atlas Search / Vector Recall:** Add `$vectorSearch` or category-sharded candidate generation when catalog size exceeds 1M SKUs.
