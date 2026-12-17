// One-off script to create (or promote) the first admin account.
// Usage:
//   cd backend
//   node scripts/createAdmin.js
//
// Reads ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD from .env. Run it once after
// setting those values; admin accounts are intentionally NOT creatable through
// the public /api/auth/register endpoint.
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

const run = async () => {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error("[seed] Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env before running this script.");
    process.exit(1);
  }
  if (ADMIN_PASSWORD.length < 8) {
    console.error("[seed] ADMIN_PASSWORD must be at least 8 characters.");
    process.exit(1);
  }

  await connectDB();

  const existing = await User.findOne({ email: ADMIN_EMAIL.toLowerCase() });
  if (existing) {
    if (existing.role !== "admin") {
      existing.role = "admin";
      await existing.save();
      console.log(`[seed] Promoted existing user ${existing.email} to admin.`);
    } else {
      console.log(`[seed] Admin ${existing.email} already exists — nothing to do.`);
    }
  } else {
    const admin = await User.create({
      fullName: ADMIN_NAME || "Admin",
      email: ADMIN_EMAIL.toLowerCase(),
      password: ADMIN_PASSWORD,
      role: "admin",
    });
    console.log(`[seed] Created admin account: ${admin.email}`);
  }

  await mongoose.connection.close();
  process.exit(0);
};

run().catch((err) => {
  console.error("[seed] Failed:", err);
  process.exit(1);
});
