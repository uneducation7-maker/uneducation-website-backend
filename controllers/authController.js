const { validationResult } = require("express-validator");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  REFRESH_COOKIE_NAME,
  refreshCookieOptions,
} = require("../utils/tokens");

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
// Created lazily so the server still boots when Google sign-in isn't configured.
let googleClient = null;
const getGoogleClient = () => {
  if (!googleClient) googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);
  return googleClient;
};

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_TIME_MS = 15 * 60 * 1000; // 15 minutes

const issueSession = (res, user) => {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
  return accessToken;
};

// @desc   Register a new student account
// @route  POST /api/auth/register
// @access Public
const register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { fullName, email, password, phone } = req.body;

  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ success: false, message: "An account with this email already exists." });
    }

    // Role is never taken from the client — every self-service signup is a student.
    // Admin accounts are created out-of-band (see scripts/createAdmin.js).
    const user = await User.create({ fullName, email, password, phone, role: "student" });

    const accessToken = issueSession(res, user);
    return res.status(201).json({ success: true, accessToken, user: user.toSafeJSON() });
  } catch (err) {
    console.error("[auth] register failed:", err.message);
    return res.status(500).json({ success: false, message: "Could not create account." });
  }
};

// @desc   Log in (student or admin — role comes from the stored user record)
// @route  POST /api/auth/login
// @access Public
const login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { email, password } = req.body;
  const genericFail = { success: false, message: "Invalid email or password." };

  try {
    const user = await User.findOne({ email: email.toLowerCase() }).select("+password");
    if (!user || !user.isActive) {
      return res.status(401).json(genericFail);
    }

    if (user.isLocked()) {
      const minutesLeft = Math.ceil((user.lockUntil - Date.now()) / 60000);
      return res.status(423).json({
        success: false,
        message: `Too many failed attempts. Try again in ${minutesLeft} minute(s).`,
      });
    }

    const match = await user.comparePassword(password);
    if (!match) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        user.lockUntil = new Date(Date.now() + LOCK_TIME_MS);
        user.failedLoginAttempts = 0;
      }
      await user.save();
      return res.status(401).json(genericFail);
    }

    // Optional role pinning: /api/auth/login?as=admin lets the admin login form
    // reject a student credential pair (and vice versa) with a clear message.
    if (req.query.as && req.query.as !== user.role) {
      return res.status(403).json({
        success: false,
        message: `This account is not registered as ${req.query.as}.`,
      });
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    user.lastLoginAt = new Date();
    await user.save();

    const accessToken = issueSession(res, user);
    return res.status(200).json({ success: true, accessToken, user: user.toSafeJSON() });
  } catch (err) {
    console.error("[auth] login failed:", err.message);
    return res.status(500).json({ success: false, message: "Login failed. Please try again." });
  }
};

// @desc   Sign in / sign up with a Google account
// @route  POST /api/auth/google
// @access Public
//
// The browser gets an ID token from Google Identity Services and posts it
// here. We verify the token's signature and audience server-side with
// google-auth-library — the client is never trusted to tell us who it is.
const googleAuth = async (req, res) => {
  if (!GOOGLE_CLIENT_ID) {
    return res.status(503).json({
      success: false,
      message: "Google sign-in is not configured on the server.",
    });
  }

  const { credential } = req.body;
  if (!credential) {
    return res.status(400).json({ success: false, message: "Missing Google credential." });
  }

  try {
    const ticket = await getGoogleClient().verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const { sub: googleId, email, name, picture, email_verified: emailVerified } = payload || {};

    if (!email || !emailVerified) {
      return res.status(401).json({
        success: false,
        message: "Your Google account has no verified email address.",
      });
    }

    // Match on googleId first, then fall back to email so someone who
    // originally registered with a password can also sign in with Google.
    let user =
      (await User.findOne({ googleId })) || (await User.findOne({ email: email.toLowerCase() }));

    if (user) {
      if (!user.isActive) {
        return res.status(403).json({ success: false, message: "This account has been disabled." });
      }
      if (!user.googleId) {
        // Link Google to the existing local account. The role and password
        // stay untouched — this only adds a second way to sign in.
        user.googleId = googleId;
      }
      if (picture) user.avatar = picture;
    } else {
      // New account. Role is forced to "student": an admin can never be
      // created by simply signing in with Google.
      user = new User({
        fullName: name || email.split("@")[0],
        email: email.toLowerCase(),
        googleId,
        avatar: picture,
        authProvider: "google",
        role: "student",
      });
    }

    // Role pinning, same as the password login: /api/auth/google?as=admin
    // lets the admin page reject a non-admin Google account.
    if (req.query.as && req.query.as !== user.role) {
      return res.status(403).json({
        success: false,
        message: `This Google account is not registered as ${req.query.as}.`,
      });
    }

    user.lastLoginAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();

    const accessToken = issueSession(res, user);
    return res.status(200).json({ success: true, accessToken, user: user.toSafeJSON() });
  } catch (err) {
    console.error("[auth] google sign-in failed:", err.message);
    return res.status(401).json({ success: false, message: "Google sign-in failed. Please try again." });
  }
};

// @desc   Exchange a valid refresh-token cookie for a new access token
// @route  POST /api/auth/refresh
// @access Public (cookie-gated)
const refresh = async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!token) {
    return res.status(401).json({ success: false, message: "No refresh session found." });
  }

  try {
    const decoded = verifyRefreshToken(token);
    const user = await User.findById(decoded.sub);

    if (!user || !user.isActive || user.tokenVersion !== decoded.tokenVersion) {
      res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
      return res.status(401).json({ success: false, message: "Session expired. Please log in again." });
    }

    // Rotate the refresh token on every use so a stolen token has a single
    // usable window before the legitimate client's next refresh invalidates it.
    const accessToken = issueSession(res, user);
    return res.status(200).json({ success: true, accessToken, user: user.toSafeJSON() });
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
    return res.status(401).json({ success: false, message: "Invalid or expired session." });
  }
};

// @desc   Log out — clears the refresh cookie and bumps tokenVersion so any
//         outstanding access tokens for this user stop working immediately.
// @route  POST /api/auth/logout
// @access Private
const logout = async (req, res) => {
  try {
    const token = req.cookies?.[REFRESH_COOKIE_NAME];
    if (token) {
      try {
        const decoded = verifyRefreshToken(token);
        await User.findByIdAndUpdate(decoded.sub, { $inc: { tokenVersion: 1 } });
      } catch (_) {
        // token already invalid/expired — nothing to invalidate
      }
    }
  } finally {
    res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
    res.status(200).json({ success: true, message: "Logged out." });
  }
};

// @desc   Return the currently authenticated user
// @route  GET /api/auth/me
// @access Private
const me = async (req, res) => {
  res.status(200).json({ success: true, user: req.user.toSafeJSON() });
};

module.exports = { register, login, googleAuth, refresh, logout, me };
