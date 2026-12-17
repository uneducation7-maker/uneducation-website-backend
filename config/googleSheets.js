const path = require("path");
const fs = require("fs");
const { google } = require("googleapis");

// Preferred method: point at the downloaded service-account JSON file directly.
// This avoids all the \n-escaping / OpenSSL "DECODER routines::unsupported"
// problems that come from pasting a private key as a single-line env string.
//
// Set in .env:
//   GOOGLE_APPLICATION_CREDENTIALS=./config/google-service-account.json
//
// Falls back to GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY if no
// keyFile is set, for backwards compatibility.

const hasKeyFile =
  !!process.env.GOOGLE_APPLICATION_CREDENTIALS &&
  fs.existsSync(path.resolve(process.cwd(), process.env.GOOGLE_APPLICATION_CREDENTIALS));

const hasInlineKey =
  !!process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && !!process.env.GOOGLE_PRIVATE_KEY;

let auth = null;

if (hasKeyFile) {
  auth = new google.auth.GoogleAuth({
    keyFile: path.resolve(process.cwd(), process.env.GOOGLE_APPLICATION_CREDENTIALS),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
} else if (hasInlineKey) {
  auth = new google.auth.JWT(
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    null,
    (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
    ["https://www.googleapis.com/auth/spreadsheets"]
  );
}

const sheets = auth ? google.sheets({ version: "v4", auth }) : null;

// True only when credentials are actually present AND a sheet ID is set —
// call this before any sheets.* call to fail gracefully instead of crashing.
const isConfigured = () => !!auth && !!process.env.GOOGLE_SHEET_ID;

module.exports = { sheets, isConfigured };