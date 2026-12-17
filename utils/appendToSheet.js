const { sheets, isConfigured } = require("../config/googleSheets");

const SPREADSHEET_ID = () => process.env.GOOGLE_SHEET_ID;
const SHEET_NAME = () => process.env.GOOGLE_SHEET_NAME || "Sheet1";

const HEADER_ROW = [
  "S.N.",
  "Date",
  "Full Name",
  "Email",
  "Phone",
  "IELTS Score",
  "GPA",
  "Passed Year",
  "Country",
  "Interested University",
  "Message",
  "Email Status",
];

const toRow = (sn, data) => [
  sn,
  data.createdAt ? new Date(data.createdAt).toLocaleString() : new Date().toLocaleString(),
  data.fullName,
  data.email,
  data.phone || "-",
  data.ieltsScore,
  data.gpa,
  data.passedYear,
  data.country,
  data.interestedUniversity,
  data.message || "-",
  data.emailStatus || "-",
];

const ensureHeader = async () => {
  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID(),
    range: `${SHEET_NAME()}!A:A`,
  });
  const rows = existing.data.values || [];
  if (rows.length === 0) {
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID(),
      range: `${SHEET_NAME()}!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [HEADER_ROW] },
    });
  }
  return rows.length;
};

// Appends a single new inquiry as the next row (called right after a student
// submits the Contact form). Best-effort — a failure here must never block
// the form response, which is why callers wrap this in their own try/catch.
const appendContactToSheet = async (data) => {
  if (!isConfigured()) {
    console.warn("[sheets] Google Sheets is not configured — skipping live sync.");
    return;
  }

  const existingRows = await ensureHeader();
  const nextSN = existingRows === 0 ? 1 : existingRows; // header counts as row 1

  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID(),
    range: `${SHEET_NAME()}!A:L`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [toRow(nextSN, data)] },
  });
};

// Rebuilds the entire sheet from the given list of contacts (admin-triggered
// "Export to Google Sheets" action). Clears existing data rows first so the
// sheet always mirrors what's currently in the database, in order.
const bulkSyncContactsToSheet = async (contacts) => {
  if (!isConfigured()) {
    const err = new Error(
      "Google Sheets is not configured on the server (GOOGLE_SHEET_ID / GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY)."
    );
    err.code = "SHEETS_NOT_CONFIGURED";
    throw err;
  }

  await sheets.spreadsheets.values.clear({
    spreadsheetId: SPREADSHEET_ID(),
    range: `${SHEET_NAME()}!A:L`,
  });

  const rows = [HEADER_ROW, ...contacts.map((c, i) => toRow(i + 1, c))];

  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID(),
    range: `${SHEET_NAME()}!A1`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: rows },
  });

  return { rowsWritten: contacts.length };
};

module.exports = { appendContactToSheet, bulkSyncContactsToSheet };
