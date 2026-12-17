const mongoose = require("mongoose");

const ContactSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    ieltsScore: { type: String, required: true, trim: true },
    gpa: { type: String, required: true, trim: true },
    passedYear: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    interestedUniversity: { type: String, required: true, trim: true },
    message: { type: String, trim: true },
    emailStatus: {
      type: String,
      enum: ["pending", "sent", "failed"],
      default: "pending",
    },
  },
  { timestamps: true }
);

ContactSchema.index({ email: 1 });
ContactSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Contact", ContactSchema);
