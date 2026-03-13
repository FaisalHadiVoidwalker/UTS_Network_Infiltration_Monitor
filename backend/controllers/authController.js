const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const userModel = require("../models/userModel");

const JWT_SECRET =
  process.env.JWT_SECRET || "network-infiltration-monitor-development-secret";
const TOKEN_EXPIRY = "1h";

function createToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
    },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY }
  );
}

async function register(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({
        message: "email and password are required.",
      });
      return;
    }

    if (String(password).length < 6) {
      res.status(400).json({
        message: "Password must contain at least 6 characters.",
      });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = await userModel.findByEmail(normalizedEmail);

    if (existingUser) {
      res.status(409).json({
        message: "Email is already registered.",
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await userModel.createUser({
      email: normalizedEmail,
      password: passwordHash,
    });

    res.status(201).json({
      message: "User registered successfully.",
      user,
      token: createToken(user),
    });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({
        message: "email and password are required.",
      });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await userModel.findByEmail(normalizedEmail);

    if (!user) {
      res.status(401).json({
        message: "Invalid credentials.",
      });
      return;
    }

    const passwordMatches = await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      res.status(401).json({
        message: "Invalid credentials.",
      });
      return;
    }

    const publicUser = await userModel.findById(user.id);

    res.json({
      message: "Login successful.",
      user: publicUser,
      token: createToken(publicUser),
    });
  } catch (error) {
    next(error);
  }
}

async function getCurrentUser(req, res, next) {
  try {
    const user = await userModel.findById(req.user.id);

    if (!user) {
      res.status(404).json({
        message: "User not found.",
      });
      return;
    }

    res.json({ user });
  } catch (error) {
    next(error);
  }
}

async function refreshToken(req, res, next) {
  try {
    const user = await userModel.findById(req.user.id);

    if (!user) {
      res.status(404).json({
        message: "User not found.",
      });
      return;
    }

    res.json({
      message: "Token refreshed successfully.",
      token: createToken(user),
    });
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    res.json({
      message: "Logout successful.",
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCurrentUser,
  login,
  logout,
  refreshToken,
  register,
};
