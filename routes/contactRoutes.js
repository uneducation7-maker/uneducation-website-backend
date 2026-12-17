const express = require("express");
const { body } = require("express-validator");
const rateLimit = require("express-rate-limit");
const {
  createContact,
  getContacts,
  getMyApplications,
  updateContact,
  deleteContact,
  bulkDeleteContacts,
  exportExcel,
  exportToSheet,
} = require("../controllers/contactController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

// Anti-spam limiter for the PUBLIC submission endpoint only. It used to sit in
// server.js in front of the whole /api/contact tree, which meant an admin
// paging through the table or saving edits could trip a 20-request cap meant
// for the contact form.
const submitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many submissions. Please try again later." },
});

const contactValidation = [
  body("fullName").trim().notEmpty().withMessage("Full name is required."),
  body("email").isEmail().withMessage("A valid email is required."),
  body("ieltsScore").trim().notEmpty().withMessage("IELTS score is required."),
  body("gpa").trim().notEmpty().withMessage("GPA is required."),
  body("passedYear").trim().notEmpty().withMessage("Passed year is required."),
  body("country").trim().notEmpty().withMessage("Country is required."),
  body("interestedUniversity")
    .trim()
    .notEmpty()
    .withMessage("Interested university is required."),
];

// Edit is a partial update — every field is optional, but anything that IS
// sent still has to be valid.
const contactUpdateValidation = [
  body("fullName").optional().trim().notEmpty().withMessage("Full name cannot be empty."),
  body("email").optional().isEmail().withMessage("A valid email is required."),
  body("ieltsScore").optional().trim().notEmpty().withMessage("IELTS score cannot be empty."),
  body("gpa").optional().trim().notEmpty().withMessage("GPA cannot be empty."),
  body("passedYear").optional().trim().notEmpty().withMessage("Passed year cannot be empty."),
  body("country").optional().trim().notEmpty().withMessage("Country cannot be empty."),
  body("interestedUniversity")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("Interested university cannot be empty."),
  body("emailStatus")
    .optional()
    .isIn(["pending", "sent", "failed"])
    .withMessage("Email status must be pending, sent or failed."),
];

// Public — anyone can submit an inquiry from the Contact Us page.
router.post("/", submitLimiter, contactValidation, createContact);

// Student — see only their own submitted applications.
router.get("/mine", protect, authorize("student", "admin"), getMyApplications);

// Everything below this line is admin-only.
router.use(protect, authorize("admin"));

router.get("/", getContacts);
router.get("/export-excel", exportExcel);
router.post("/export-sheet", exportToSheet);
router.post("/bulk-delete", bulkDeleteContacts);
router.put("/:id", contactUpdateValidation, updateContact);
router.delete("/:id", deleteContact);

module.exports = router;
