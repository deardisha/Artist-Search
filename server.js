const express = require("express");
const app = express();
const axios = require("axios");
const path = require("path");
const tokenManager = require("./tokenManager");
const mongoose = require("mongoose");
require("dotenv").config(); // for .env file
const cookieParser = require("cookie-parser");
const authRoutes = require("./routes/auth");

app.use(express.json());
app.use(cookieParser());
app.use("/auth", require("./routes/auth"));

// Serve static files (CSS, JS, Images)
app.use(express.static(path.join(__dirname, "public")));
app.use(express.static(path.join(__dirname, "static")));
app.use(express.static(path.join(__dirname, "artist-search-frontend/build")));

// // Connect to MongoDB
mongoose
  .connect(process.env.MONGO_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log("✅ Connected to MongoDB Atlas"))
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err);
    process.exit(1);
  });

// Search artists Endpoint
app.get("/api/search", async (req, res) => {
  const query = req.query.q;
  if (!query) return res.status(400).json({ error: "Missing query" });

  try {
    await tokenManager.refreshToken(); // Ensure a valid token
    const token = await tokenManager.getToken();
    console.log("🔑 Using Token:", token); // Log token for debugging

    const response = await axios.get(
      `https://api.artsy.net/api/search?q=${query}&type=artist&size=10`,
      {
        headers: { "X-XAPP-Token": token },
      }
    );

    console.log("Artsy API Response:", response.data);

    const artistResults = response.data._embedded.results
      .filter((result) => result.type === "artist")
      .map((result) => ({
        id: result._links.self.href.split("/").pop(),
        name: result.title || "Unknown Artist",
        thumbnail: result._links?.thumbnail?.href || "/static/artsy_logo.svg",
      }));

    res.json(artistResults);
  } catch (error) {
    console.error("API Error:", error.response?.data || error.message);
    res.status(500).json({ error: "Failed to fetch data" });
  }
});

// Artist details or similar artists Endpoint
app.get("/api/artists", async (req, res) => {
  const artistId = req.query.id; // Get artist ID from query parameter
  const similarToArtistId = req.query.similar_to_artist_id; // Get similar artist ID from query parameter

  if (artistId) {
    // Handle fetching details of a single artist
    console.log("Fetching artist details for ID:", artistId);
    try {
      await tokenManager.refreshToken();
      const token = await tokenManager.getToken();

      const response = await axios.get(
        `https://api.artsy.net/api/artists/${artistId}`,
        {
          headers: { "X-XAPP-Token": token },
        }
      );

      const artistDetails = {
        id: artistId,
        name: response.data.name || "",
        birthday: response.data.birthday || "",
        deathday: response.data.deathday || "",
        nationality: response.data.nationality || "",
        biography: response.data.biography || "",
        thumbnail:
          response.data._links?.thumbnail?.href || "/static/no_image.png",
      };

      return res.json(artistDetails);
    } catch (error) {
      console.error("API Error:", error.response?.data || error.message);
      return res.status(500).json({ error: "Failed to fetch artist details" });
    }
  } else if (similarToArtistId) {
    // Handle fetching similar artists based on the similar_to_artist_id
    console.log("Fetching similar artists to ID:", similarToArtistId);
    try {
      await tokenManager.refreshToken();
      const token = await tokenManager.getToken();

      // Add the 'size' parameter to fetch up to 10 similar artists
      const response = await axios.get(
        `https://api.artsy.net/api/artists?similar_to_artist_id=${similarToArtistId}&size=10`,
        {
          headers: { "X-XAPP-Token": token },
        }
      );

      const similarArtists = response.data._embedded.artists.map((artist) => ({
        id: artist.id || "Unknown ID",
        name: artist.name || "Unknown Artist",
        thumbnail: artist._links?.thumbnail?.href || "/static/no_image.png",
      }));

      return res.json(similarArtists);
    } catch (error) {
      console.error("API Error:", error.response?.data || error.message);
      return res.status(500).json({ error: "Failed to fetch similar artists" });
    }
  } else {
    return res
      .status(400)
      .json({ error: "Missing artist ID or similar_to_artist_id" });
  }
});

// Artworks Endpoint
app.get("/api/artworks", async (req, res) => {
  const artistId = req.query.artist_id; // Get the artist_id from the query parameter
  if (!artistId) return res.status(400).json({ error: "Missing artist_id" });

  try {
    // Ensure the token is refreshed before making the request
    await tokenManager.refreshToken();
    const token = await tokenManager.getToken(); // Get the token

    // Call the Artsy API to fetch artworks by artist ID
    const response = await axios.get(
      `https://api.artsy.net/api/artworks?artist_id=${artistId}&size=10`,
      {
        headers: { "X-XAPP-Token": token },
      }
    );

    // Extract the required fields from the API response
    const artworks = response.data._embedded.artworks.map((artwork) => ({
      id: artwork.id || "Unknown ID",
      title: artwork.title || "Untitled",
      date: artwork.date || "Unknown",
      thumbnail: artwork._links?.thumbnail?.href || "/static/no_image.png",
    }));

    // Return the artworks data as JSON
    res.json(artworks);
  } catch (error) {
    console.error("API Error:", error.response?.data || error.message);
    res.status(500).json({ error: "Failed to fetch artworks" });
  }
});

// Genes Endpoint
app.get("/api/genes", async (req, res) => {
  const artworkId = req.query.artwork_id; // Get the artwork_id from the query parameter
  if (!artworkId) return res.status(400).json({ error: "Missing artwork_id" });

  try {
    // Ensure the token is refreshed before making the request
    await tokenManager.refreshToken();
    const token = await tokenManager.getToken(); // Get the token

    // Call the Artsy API to fetch categories (genes) for the artwork
    const response = await axios.get(
      `https://api.artsy.net/api/genes?artwork_id=${artworkId}`,
      {
        headers: { "X-XAPP-Token": token },
      }
    );

    // Extract the required fields from the API response
    const categories = response.data._embedded.genes.map((category) => ({
      name: category.name || "Unknown Category",
      thumbnail: category._links?.thumbnail?.href || "/static/no_image.png",
    }));

    // Return the categories data as JSON
    res.json(categories);
  } catch (error) {
    console.error("API Error:", error.response?.data || error.message);
    res.status(500).json({ error: "Failed to fetch categories" });
  }
});

// must come AFTER all your API routes
app.use(express.static(path.join(__dirname, "artist-search-frontend/build")));

app.get("*", (req, res) => {
  res.sendFile(
    path.join(__dirname, "artist-search-frontend/build", "index.html")
  );
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));
