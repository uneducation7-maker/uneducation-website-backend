const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const UserSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      index: true,
    },
    // Password is only required for local (email + password) accounts. Users
    // who signed up with Google never set one, so requiring it would block
    // their record from saving.
    password: {
      type: String,
      minlength: 8,
      select: false,
      required: function requirePassword() {
        return this.authProvider === "local";
      },
    },
    // How this account signs in. "google" accounts authenticate via a Google
    // ID token; "local" accounts via email + password.
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },
    // Google's stable user id ("sub" claim). Sparse so local accounts (which
    // have no googleId) don't collide on the unique index.
    googleId: { type: String, index: { unique: true, sparse: true } },
    avatar: { type: String, trim: true },
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
    },
    phone: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
    // Incrementing this invalidates every refresh token issued before the bump
    // (used on password change / manual "log out everywhere").
    tokenVersion: { type: Number, default: 0 },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },
  },
  { timestamps: true }
);

UserSchema.pre("save", async function hashPassword(next) {
  if (!this.isModified("password") || !this.password) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

UserSchema.methods.comparePassword = function comparePassword(candidate) {
  // Google-only accounts have no password hash — never let an empty/absent
  // hash compare as a match.
  if (!this.password) return Promise.resolve(false);
  return bcrypt.compare(candidate, this.password);
};

UserSchema.methods.isLocked = function isLocked() {
  return Boolean(this.lockUntil && this.lockUntil > Date.now());
};

UserSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id,
    fullName: this.fullName,
    email: this.email,
    role: this.role,
    phone: this.phone || "",
    avatar: this.avatar || "",
    authProvider: this.authProvider,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model("User", UserSchema);
