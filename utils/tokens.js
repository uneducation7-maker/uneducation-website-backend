const jwt = require("jsonwebtoken");

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;
const ACCESS_EXPIRES = process.env.JWT_ACCESS_EXPIRES || "15m";
const REFRESH_EXPIRES = process.env.JWT_REFRESH_EXPIRES || "7d";
const REFRESH_EXPIRES_MS = 7 * 24 * 60 * 60 * 1000; // keep cookie maxAge in sync w/ default above

if (!ACCESS_SECRET || !REFRESH_SECRET) {
  // Fail loudly at boot rather than silently signing tokens with "undefined".
  throw new Error(
    "[auth] JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in the environment (.env)."
  );
}

const signAccessToken = (user) =>
  jwt.sign(
    { sub: user._id.toString(), role: user.role, tokenVersion: user.tokenVersion },
    ACCESS_SECRET,
    { expiresIn: ACCESS_EXPIRES }
  );

const signRefreshToken = (user) =>
  jwt.sign(
    { sub: user._id.toString(), role: user.role, tokenVersion: user.tokenVersion },
    REFRESH_SECRET,
    { expiresIn: REFRESH_EXPIRES }
  );

const verifyAccessToken = (token) => jwt.verify(token, ACCESS_SECRET);
const verifyRefreshToken = (token) => jwt.verify(token, REFRESH_SECRET);

const REFRESH_COOKIE_NAME = "un_refresh_token";

const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/api/auth",
  maxAge: REFRESH_EXPIRES_MS,
});

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  REFRESH_COOKIE_NAME,
  refreshCookieOptions,
};
