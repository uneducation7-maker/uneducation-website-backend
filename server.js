require("dotenv").config();
const dns = require("node:dns/promises");
dns.setServers(["8.8.8.8", "1.1.1.1"]);
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const connectDB = require("./config/db");
const contactRoutes = require("./routes/contactRoutes");
const authRoutes = require("./routes/authRoutes");
const mongoose = require("mongoose");
const app = express();

connectDB();

app.set("trust proxy", 1); // needed so express-rate-limit sees real client IPs behind a proxy/load balancer

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "https://www.uneducation.edu.np/",
    credentials: true, // required so the httpOnly refresh-token cookie is sent/received
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api", apiLimiter);

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/contact", contactRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Centralized error handler — keeps stack traces out of API responses.
app.use((err, req, res, next) => {
  console.error("[server] Unhandled error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.expose ? err.message : "Something went wrong. Please try again.",
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`[server] U.N. Education API running on port ${PORT}`));
