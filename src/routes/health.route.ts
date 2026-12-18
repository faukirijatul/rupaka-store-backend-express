import express from "express";
import mongoose from "mongoose";

const router = express.Router();

router.get("/", async (_req, res) => {
  const dbState = mongoose.connection.readyState;
  const statusMap = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };

  const healthy = dbState === 1;

  res.status(healthy ? 200 : 503).json({
    status: healthy ? "healthy" : "unhealthy",
    timestamp: new Date().toISOString(),
    database: statusMap[dbState as keyof typeof statusMap],
    uptime: process.uptime(),
  });
});

export default router;
