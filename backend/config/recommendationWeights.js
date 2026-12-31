module.exports = {
  weights: {
    category: 0.4,
    wishlistOverlap: 0.25,
    recencyHistory: 0.2,
    popularity: 0.15,
  },
  limits: {
    maxBrowsingHistoryPerUser: 50,
    topCategoriesCount: 3,
    candidatePoolCap: 300,
    perSourceCandidateCap: 120,
    coWishlistSampleUsers: 100,
    defaultResultLimit: 12,
    maxResultLimit: 30,
    maxPerCategory: 4,
    cacheTtlMs: 60 * 1000,
    recencyHalfLifeDays: 14,
  },
};
