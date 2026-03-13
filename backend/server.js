const cors = require("cors");
const express = require("express");
const path = require("path");

const { initializeDatabase } = require("./database");

const { errorHandler, notFound } = require("./middleware/errorMiddleware");
const authRoutes = require("./routes/authRoutes");
const nodeRoutes = require("./routes/nodeRoutes");

const app = express();
const PORT = process.env.PORT || 3000;
const frontendDirectory = path.join(__dirname, "..", "frontend");

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(frontendDirectory));

app.get("/", (req, res) => {
  res.json({
    application: "Network Infiltration Monitor API",
    status: "online",
    port: Number(PORT),
    endpoints: {
      auth: "/auth",
      nodes: "/nodes",
    },
  });
});

app.use("/auth", authRoutes);
app.use("/api/auth", authRoutes);
app.use("/nodes", nodeRoutes);
app.use("/api/nodes", nodeRoutes);

app.use(notFound);
app.use(errorHandler);

async function startServer() {
  await initializeDatabase();

  return app.listen(PORT, () => {
    console.log(`Network Infiltration Monitor API is running on port ${PORT}`);
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("Failed to initialize the database.", error);
    process.exit(1);
  });
}

module.exports = app;
module.exports.startServer = startServer;
