const express = require("express");
const router = express.Router();
const cookieParser = require("cookie-parser");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");

// REGISTER ROUTE
router.post("/register", async (req, res) => {
  try {
    console.log("🛬 Incoming register request:", req.body);
    const { fullname, email, password } = req.body;

    if (!fullname || !email || !password) {
      return res.status(400).json({ error: "All fields are required." });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ error: "Email is already registered." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const hash = crypto
      .createHash("sha1")
      .update(email.trim().toLowerCase())
      .digest("hex");
    const gravatarUrl = `https://www.gravatar.com/avatar/${hash}?d=identicon`;

    const user = new User({
      fullname,
      email,
      password: hashedPassword,
      profileImageUrl: gravatarUrl,
    });

    await user.save();

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
      expiresIn: "1h",
    });

    res.cookie("token", token, {
      httpOnly: true,
      maxAge: 60 * 60 * 1000,
      sameSite: "lax",
      secure: false,
    });

    res.json({
      message: "Registration successful",
      user: {
        fullname: user.fullname,
        email: user.email,
        profileImageUrl: gravatarUrl,
      },
    });
  } catch (err) {
    console.error("Backend registration error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// LOGIN ROUTE
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ error: "Email and password are required." });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: "User not found." });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(400).json({ error: "Incorrect password." });
    }

    // Recalculate gravatar in case profileImageUrl is missing
    let profileImageUrl = user.profileImageUrl;
    if (!profileImageUrl) {
      const hash = crypto
        .createHash("sha1")
        .update(email.trim().toLowerCase())
        .digest("hex");
      profileImageUrl = `https://www.gravatar.com/avatar/${hash}?d=identicon`;
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
      expiresIn: "1h",
    });

    res.cookie("token", token, {
      httpOnly: true,
      maxAge: 60 * 60 * 1000,
      sameSite: "lax",
      secure: false,
    });

    res.json({
      message: "Login successful",
      user: {
        fullname: user.fullname,
        email: user.email,
        profileImageUrl,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// LOGOUT ROUTE
router.post("/logout", (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
  });
  res.json({ message: "Logged out" });
});

// Middleware to extract user ID from cookie
function getUserIdFromToken(req) {
  const token = req.cookies.token;
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded.id;
  } catch (err) {
    return null;
  }
}

// DELETE /auth/delete
router.delete("/delete", async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: "Unauthorized" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.id;

    await User.findByIdAndDelete(userId);

    res.clearCookie("token", {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
    });

    res.json({ message: "Account deleted" });
  } catch (err) {
    console.error("Delete error:", err);
    res.status(500).json({ error: "Failed to delete account" });
  }
});

// /auth/me
router.get("/me", async (req, res) => {
  const token = req.cookies.token;
  if (!token) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json({
      user: {
        id: user._id,
        fullname: user.fullname,
        email: user.email,
        profileImageUrl: user.profileImageUrl,
        favorites: user.favorites.sort(
          (a, b) => new Date(b.addedAt) - new Date(a.addedAt)
        ),
      },
    });
  } catch (err) {
    console.error("/me error:", err);
    res.status(401).json({ error: "Invalid or expired token" });
  }
});

// Add artist to favorites
// ADD TO FAVORITES
router.post("/favorites", async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: "Unauthorized" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    const { artistId, name, thumbnail, birthday, deathday, nationality } =
      req.body;

    // Check if already in favorites
    const already = user.favorites.find((f) => f.artistId === artistId);
    if (already) {
      return res.status(400).json({ error: "Artist already in favorites." });
    }

    // Push full artist info
    user.favorites.push({
      artistId,
      name,
      thumbnail,
      birthday: birthday || "",
      deathday: deathday || "",
      nationality: nationality || "",
      addedAt: new Date(),
    });

    await user.save();

    res.json({
      favorites: user.favorites.sort(
        (a, b) => new Date(b.addedAt) - new Date(a.addedAt)
      ),
    });
  } catch (err) {
    console.error("Add to favorites error:", err);
    res.status(500).json({ error: "Failed to add favorite" });
  }
});

// Remove artist from favorites
router.delete("/favorites/:artistId", async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: "Unauthorized" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    user.favorites = user.favorites.filter(
      (f) => f.artistId !== req.params.artistId
    );

    await user.save();

    res.json({ message: "Removed from favorites", favorites: user.favorites });
  } catch (err) {
    console.error("Remove favorite error:", err);
    res.status(500).json({ error: "Failed to remove from favorites" });
  }
});

//Get all favorites
router.get("/favorites", async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: "Unauthorized" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    res.json({
      favorites: user.favorites.sort(
        (a, b) => new Date(b.addedAt) - new Date(a.addedAt)
      ),
    });
  } catch (err) {
    console.error("Get favorites error:", err);
    res.status(500).json({ error: "Failed to retrieve favorites" });
  }
});
//Similar Artists
router.get("/similar", async (req, res) => {
  const id = req.query.id;
  if (!id) return res.status(400).json({ error: "Missing artist ID" });

  try {
    const artsyRes = await fetch(
      `https://api.artsy.net/api/artists/${id}/similar`,
      {
        headers: {
          "X-Xapp-Token": process.env.ARTSY_TOKEN,
        },
      }
    );

    const data = await artsyRes.json();
    res.json(data._embedded.artists);
  } catch (err) {
    console.error("Error fetching similar artists:", err);
    res.status(500).json({ error: "Failed to fetch similar artists" });
  }
});
module.exports = router;
