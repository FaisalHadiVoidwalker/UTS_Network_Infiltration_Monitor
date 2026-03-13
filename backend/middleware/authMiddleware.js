const jwt = require("jsonwebtoken");

const JWT_SECRET =
  process.env.JWT_SECRET || "network-infiltration-monitor-development-secret";

function authenticateToken(req, res, next) {
  const authorizationHeader = req.headers.authorization || "";

  if (!authorizationHeader.startsWith("Bearer ")) {
    res.status(401).json({
      message: "Unauthorized.",
    });
    return;
  }

  const token = authorizationHeader.slice(7);

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    res.status(401).json({
      message: "Unauthorized.",
    });
  }
}

module.exports = {
  authenticateToken,
};
