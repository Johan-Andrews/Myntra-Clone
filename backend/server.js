const { env } = require("./config/env");
const { connectDB } = require("./config/db");
const { createApp } = require("./app");

const app = createApp({ autoConnectDb: true });

if (require.main === module) {
  connectDB()
    .then(() => {
      console.log("MongoDB connected");
      app.listen(env.PORT, () => {
        console.log(`Server is running on port ${env.PORT}`);
      });
    })
    .catch((err) => {
      console.error("Failed to connect to MongoDB:", err.message);
      process.exit(1);
    });
}

module.exports = app;
