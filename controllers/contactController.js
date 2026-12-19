const { validationResult } = require("express-validator");
const Contact = require("../models/Contact");
const { sendContactEmail } = require("../utils/sendEmail");
const { appendContactToSheet, bulkSyncContactsToSheet } = require("../utils/appendToSheet");
const { buildContactsWorkbook } = require("../utils/excelExport");

// Only these fields may ever be written by the admin edit form. Whitelisting
// keeps a crafted request from touching _id, timestamps or anything else.
const EDITABLE_FIELDS = [
  "fullName",
  "email",
  "phone",
  "ieltsScore",
  "gpa",
  "passedYear",
  "country",
  "interestedUniversity",
  "message",
  "emailStatus",
];

// Notifications are best-effort and run after the HTTP response.
// The saved contact is the source of truth if a notification fails.
async function processContactNotifications(contact) {
  let emailStatus = "failed";

  if (process.env.CONTACT_EMAIL_ENABLED !== "false") {
    try {
      await sendContactEmail(contact);
      emailStatus = "sent";
    } catch (err) {
      console.error("[mail] Failed to send inquiry email:", err.message);
    }
  } else {
    console.log("[mail] Contact email disabled by configuration");
  }

  contact.emailStatus = emailStatus;
  try {
    // Update only the notification status; leave other fields untouched.
    await Contact.updateOne({ _id: contact._id }, { $set: { emailStatus } });
  } catch (err) {
    console.error("[db] Failed to update emailStatus:", err.message);
  }

  try {
    await appendContactToSheet(contact);
  } catch (err) {
    console.error("[sheets] Failed to append row:", err.message);
  }
}

// @desc   Create a new contact/application inquiry
// @route  POST /api/contact
// @access Public
const createContact = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const {
    fullName,
    email,
    phone,
    ieltsScore,
    gpa,
    passedYear,
    country,
    interestedUniversity,
    message,
  } = req.body;

  let contact;
  const startedAt = Date.now();
  try {
    contact = await Contact.create({
      fullName,
      email,
      phone,
      ieltsScore,
      gpa,
      passedYear,
      country,
      interestedUniversity,
      message,
      emailStatus: "pending",
    });
  } catch (err) {
    console.error("[db] Failed to save contact:", err.message);
    return res.status(500).json({
      success: false,
      message: "Something went wrong while saving your inquiry. Please try again.",
    });
  }

  console.log(`[db] Contact saved in ${Date.now() - startedAt}ms`);

  // Confirm submission only after MongoDB successfully saves the record.
  res.status(201).json({
    success: true,
    message: "Your application has been submitted successfully. Our team will follow up.",
    data: contact,
  });

  // Do not block the student's request on email or Google Sheets.
  // This is best-effort work, not a durable job queue.
  setImmediate(() => {
    processContactNotifications(contact).catch((err) => {
      console.error("[contact] Notification processing failed:", err.message);
    });
  });
};

// @desc   Get all contact inquiries (paginated, searchable)
// @route  GET /api/contact
// @access Private (admin only)
const getContacts = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const search = (req.query.search || "").trim();

    const filter = search
      ? {
          $or: [
            { fullName: { $regex: search, $options: "i" } },
            { email: { $regex: search, $options: "i" } },
            { country: { $regex: search, $options: "i" } },
            { interestedUniversity: { $regex: search, $options: "i" } },
          ],
        }
      : {};

    const [contacts, total] = await Promise.all([
      Contact.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Contact.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: contacts.length,
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
      data: contacts,
    });
  } catch (err) {
    console.error("[db] Failed to fetch inquiries:", err.message);
    res.status(500).json({ success: false, message: "Failed to fetch inquiries." });
  }
};

// @desc   Get the logged-in student's own submitted applications
// @route  GET /api/contact/mine
// @access Private (student)
const getMyApplications = async (req, res) => {
  try {
    const contacts = await Contact.find({ email: req.user.email }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: contacts.length, data: contacts });
  } catch (err) {
    console.error("[db] Failed to fetch student applications:", err.message);
    res.status(500).json({ success: false, message: "Failed to fetch your applications." });
  }
};

// @desc   Update a single inquiry
// @route  PUT /api/contact/:id
// @access Private (admin only)
const updateContact = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  try {
    const updates = {};
    EDITABLE_FIELDS.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = typeof req.body[field] === "string" ? req.body[field].trim() : req.body[field];
      }
    });

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: "Nothing to update." });
    }

    const contact = await Contact.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!contact) {
      return res.status(404).json({ success: false, message: "Application not found." });
    }

    return res.status(200).json({
      success: true,
      message: "Application updated.",
      data: contact,
    });
  } catch (err) {
    console.error("[db] Failed to update inquiry:", err.message);
    const status = err.name === "CastError" ? 400 : 500;
    return res.status(status).json({
      success: false,
      message: status === 400 ? "Invalid application id." : "Failed to update the application.",
    });
  }
};

// @desc   Delete a single inquiry
// @route  DELETE /api/contact/:id
// @access Private (admin only)
const deleteContact = async (req, res) => {
  try {
    const contact = await Contact.findByIdAndDelete(req.params.id);
    if (!contact) {
      return res.status(404).json({ success: false, message: "Application not found." });
    }
    return res.status(200).json({
      success: true,
      message: `Deleted the application from ${contact.fullName}.`,
      data: { id: contact._id },
    });
  } catch (err) {
    console.error("[db] Failed to delete inquiry:", err.message);
    const status = err.name === "CastError" ? 400 : 500;
    return res.status(status).json({
      success: false,
      message: status === 400 ? "Invalid application id." : "Failed to delete the application.",
    });
  }
};

// @desc   Delete several inquiries at once (checkbox selection in the admin table)
// @route  POST /api/contact/bulk-delete
// @access Private (admin only)
const bulkDeleteContacts = async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
  if (ids.length === 0) {
    return res.status(400).json({ success: false, message: "No applications selected." });
  }

  try {
    const result = await Contact.deleteMany({ _id: { $in: ids } });
    return res.status(200).json({
      success: true,
      message: `Deleted ${result.deletedCount} application(s).`,
      deletedCount: result.deletedCount,
    });
  } catch (err) {
    console.error("[db] Bulk delete failed:", err.message);
    return res.status(500).json({ success: false, message: "Failed to delete the selected applications." });
  }
};

// @desc   Download every inquiry as a real .xlsx workbook
// @route  GET /api/contact/export-excel?search=
// @access Private (admin only)
//
// Honours the same `search` filter as the table, so the admin can export
// either everything or just the rows they're currently looking at.
const exportExcel = async (req, res) => {
  try {
    const search = (req.query.search || "").trim();
    const filter = search
      ? {
          $or: [
            { fullName: { $regex: search, $options: "i" } },
            { email: { $regex: search, $options: "i" } },
            { country: { $regex: search, $options: "i" } },
            { interestedUniversity: { $regex: search, $options: "i" } },
          ],
        }
      : {};

    const contacts = await Contact.find(filter).sort({ createdAt: -1 }).lean();
    const buffer = buildContactsWorkbook(contacts);

    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `un-education-applications-${stamp}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    // Lets the browser read the filename back off a fetch/XHR response.
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    res.setHeader("Content-Length", buffer.length);
    return res.status(200).send(buffer);
  } catch (err) {
    console.error("[excel] Export failed:", err.message);
    return res.status(500).json({ success: false, message: "Failed to generate the Excel file." });
  }
};

// @desc   Push every inquiry currently in MongoDB into the connected Google Sheet
// @route  POST /api/contact/export-sheet
// @access Private (admin only)
const exportToSheet = async (req, res) => {
  try {
    const contacts = await Contact.find().sort({ createdAt: 1 });
    const result = await bulkSyncContactsToSheet(contacts);
    const sheetUrl = `https://docs.google.com/spreadsheets/d/${process.env.GOOGLE_SHEET_ID}/edit`;
    res.status(200).json({
      success: true,
      message: `Synced ${result.rowsWritten} record(s) to Google Sheets.`,
      sheetUrl,
    });
  } catch (err) {
    console.error("[sheets] Bulk export failed:", err.message);
    const status = err.code === "SHEETS_NOT_CONFIGURED" ? 400 : 500;
    res.status(status).json({ success: false, message: err.message });
  }
};

module.exports = {
  createContact,
  getContacts,
  getMyApplications,
  updateContact,
  deleteContact,
  bulkDeleteContacts,
  exportExcel,
  exportToSheet,
};
