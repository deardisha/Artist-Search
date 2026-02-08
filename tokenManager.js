const axios = require("axios");
require("dotenv").config();

const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;

class TokenManager {
  constructor() {
    this.token = null;
    this.expiryTime = 0;
  }

  async getToken() {
    if (!this.token || Date.now() >= this.expiryTime) {
      console.log("Token expired or missing. Refreshing...");
      await this.refreshToken();
    }
    return this.token;
  }

  async refreshToken() {
    try {
      console.log("Requesting new XAPP token...");
      const url = "https://api.artsy.net/api/tokens/xapp_token";
      const payload = { client_id: CLIENT_ID, client_secret: CLIENT_SECRET };
      const response = await axios.post(url, payload);

      if (response.status === 201) {
        this.token = response.data.token;
        this.expiryTime = Date.now() + 7 * 24 * 60 * 60 * 1000; // 1 week expiry
        console.log("New Token Acquired:", this.token);
      } else {
        console.error("Failed to refresh token:", response.data);
        throw new Error("Could not retrieve Artsy API token.");
      }
    } catch (error) {
      console.error("🚨 Error refreshing token:", error.message);
      throw error;
    }
  }
}

// Export a singleton instance
module.exports = new TokenManager();
