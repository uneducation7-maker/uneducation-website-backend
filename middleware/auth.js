const User = require("../models/User");
const { verifyAccessToken } = require("../utils/tokens");

// Reads the access token from the Authorization header ("Bearer <token>").
// The access token is short-lived and kept in memory on the client — never
// in localStorage — so it can't be lifted by an XSS payload at rest.
const protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;

    if (!token) {
      return res.status(401).json({ success: false, message: "Not authenticated." });
    }

    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.sub);

    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: "Account not found or disabled." });
    }

    // If tokenVersion was bumped (password change / forced logout) since this
    // access token was issued, reject it even though it hasn't expired yet.
    if (user.tokenVersion !== decoded.tokenVersion) {
      return res.status(401).json({ success: false, message: "Session expired. Please log in again." });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ success: false, code: "TOKEN_EXPIRED", message: "Access token expired." });
    }
    return res.status(401).json({ success: false, message: "Invalid authentication token." });
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: "You don't have permission to do that." });
  }
  next();
};

module.exports = { protect, authorize };
