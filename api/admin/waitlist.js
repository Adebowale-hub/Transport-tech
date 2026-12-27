const crypto = require("node:crypto");
const db = require("../_lib/db");

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }
  res.end(JSON.stringify(payload));
}

function timingSafeMatch(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string" || !provided || !expected) {
    return false;
  }
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function escapeCsvCell(value) {
  let str = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatCsv(signups) {
  const header = "id,email,welcome_email_sent,created_at";
  const rows = signups.map((row) => [
    escapeCsvCell(row.id),
    escapeCsvCell(row.email),
    escapeCsvCell(Boolean(row.welcome_email_sent)),
    escapeCsvCell(row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at)
  ].join(","));
  return [header, ...rows].join("\r\n") + "\r\n";
}

function createAdminWaitlistHandler(deps = {}) {
  const listWaitlistSignups = deps.listWaitlistSignups || db.listWaitlistSignups;
  const getAdminPassword = deps.getAdminPassword || (() => process.env.ADMIN_PASSWORD?.trim() || "");
  const logger = deps.logger || console;

  return async function adminWaitlistHandler(req, res) {
    if (req.method !== "GET") {
      return sendJson(res, 405, { ok: false, error: "Method not allowed." }, { Allow: "GET" });
    }

    const expectedPassword = getAdminPassword();
    if (!expectedPassword) {
      return sendJson(res, 503, { ok: false, error: "ADMIN_PASSWORD is not configured on the server." });
    }

    const authHeader = req.headers?.authorization || req.headers?.Authorization || "";
    const provided = typeof authHeader === "string" && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (!timingSafeMatch(provided, expectedPassword)) {
      return sendJson(res, 401, { ok: false, error: "Invalid admin password." }, { "WWW-Authenticate": "Bearer" });
    }

    let signups;
    try {
      signups = await listWaitlistSignups();
    } catch (err) {
      logger.error("Failed to list waitlist signups:", err);
      return sendJson(res, 500, { ok: false, error: "Could not load waitlist signups." });
    }

    const url = new URL(req.url || "/api/admin/waitlist", "http://localhost");
    if (url.searchParams.get("format") === "csv") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Disposition", 'attachment; filename="unitransit-waitlist.csv"');
      res.end(formatCsv(signups));
      return;
    }

    return sendJson(res, 200, {
      ok: true,
      count: signups.length,
      signups
    });
  };
}

const handler = createAdminWaitlistHandler();
handler.createAdminWaitlistHandler = createAdminWaitlistHandler;
handler.formatCsv = formatCsv;
handler.timingSafeMatch = timingSafeMatch;

module.exports = handler;
