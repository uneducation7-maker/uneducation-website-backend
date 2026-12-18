require("dotenv").config();

const dns = require("node:dns/promises");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");

const connectDB = require("./config/db");
const contactRoutes = require("./routes/contactRoutes");
const authRoutes = require("./routes/authRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

// DNS configuration for local development only
if (process.env.NODE_ENV !== "production") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

// Connect to MongoDB
connectDB();

// Trust Render proxy
app.set("trust proxy", 1);

// Security middleware
app.use(helmet());

// Allowed frontend origins
const allowedOrigins = [
  "https://www.uneducation.edu.np",
  "https://uneducation.edu.np",
  "https://uneducation-website-front.uneducation7.workers.dev",
  "http://localhost:5173",
];

// if (process.env.NODE_ENV !== "production") {
//   allowedOrigins.push("http://localhost:5173");
// }

if (process.env.CLIENT_ORIGIN) {
  allowedOrigins.push(
    process.env.CLIENT_ORIGIN.trim().replace(/\/+$/, "")
  );
}

// CORS configuration
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS"
    ]
  })
);

// Request parsers
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false
});

// Backend homepage
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "U.N. Education API is live"
  });
});

// Database health check
app.get("/api/health", (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "unavailable",
    server: "running",
    database: connected ? "connected" : "disconnected"
  });
});

// Apply rate limiting
app.use("/api", apiLimiter);

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/contact", contactRoutes);

// Handle unavailable routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error("[server] Unhandled error:", err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(err.status || 500).json({
    success: false,
    message: err.expose
      ? err.message
      : "Something went wrong. Please try again."
  });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `[server] U.N. Education API running on port ${PORT}`
  );
});
