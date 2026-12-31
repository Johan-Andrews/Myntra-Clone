const { createApp } = require("../backend/app");

let waitUntilFn = null;
try {
  // Optional @vercel/functions helper when deployed on Vercel
  ({ waitUntil: waitUntilFn } = require("@vercel/functions"));
} catch {
  waitUntilFn = null;
}

const app = createApp({ autoConnectDb: true });

module.exports = (req, res) => {
  if (waitUntilFn) {
    req.waitUntil = waitUntilFn;
  }
  return app(req, res);
};
