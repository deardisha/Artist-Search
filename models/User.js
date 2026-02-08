const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    fullname: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true }, // stored hashed
    profileImageUrl: { type: String, required: true },
    favorites: [
      {
        artistId: String,
        name: String,
        birthday: String,
        deathday: String,
        nationality: String,
        thumbnail: String,
        addedAt: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("User", userSchema);
