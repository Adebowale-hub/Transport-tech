const db = require("./_lib/db");
const mailer = require("./_lib/mailer");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_BODY_BYTES = 16 * 1024;

function normalizeEmail(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

function isValidEmail(email) {
  return email.length > 0 && email.length <= 254 && EMAIL_PATTERN.test(email);
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }
  res.end(body);
}

async function readJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") {
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString("utf8");
      return text.trim() ? JSON.parse(text) : {};
    }
    if (typeof req.body === "object") {
      return req.body;
    }
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    req.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Payload too large"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error("Invalid JSON body"), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function createWaitlistHandler(deps = {}) {
  const addWaitlistEmail = deps.addWaitlistEmail || db.addWaitlistEmail;
  const markWelcomeEmailSent = deps.markWelcomeEmailSent || db.markWelcomeEmailSent;
  const sendWaitlistAcknowledgment = deps.sendWaitlistAcknowledgment || mailer.sendWaitlistAcknowledgment;
  const logger = deps.logger || console;

  return async function waitlistHandler(req, res) {
    if (req.method !== "POST") {
      return sendJson(res, 405, { ok: false, error: "Method not allowed." }, { Allow: "POST" });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      const status = err.statusCode || 400;
      return sendJson(res, status, { ok: false, error: err.message || "Invalid JSON request." });
    }

    const email = normalizeEmail(body?.email);
    if (!isValidEmail(email)) {
      return sendJson(res, 400, { ok: false, error: "Enter a valid email address to continue." });
    }

    let insertResult;
    try {
      insertResult = await addWaitlistEmail(email);
    } catch (err) {
      logger.error("Waitlist database error:", err);
      return sendJson(res, 500, { ok: false, error: "Could not save your signup right now. Please try again." });
    }

    if (!insertResult.inserted) {
      return sendJson(res, 200, {
        ok: true,
        alreadyRegistered: true,
        emailSent: false,
        message: "You’re already on the list! Watch your inbox for UniTransit updates."
      });
    }

    let emailSent = false;
    try {
      await sendWaitlistAcknowledgment(email);
      emailSent = true;
      try {
        await markWelcomeEmailSent(email);
      } catch (updateErr) {
        logger.error("Failed to update welcome_email_sent flag:", updateErr);
      }
    } catch (mailErr) {
      logger.error("Failed to send waitlist acknowledgment email:", mailErr);
    }

    return sendJson(res, 201, {
      ok: true,
      alreadyRegistered: false,
      emailSent,
      message: emailSent
        ? "You’re on the list! Check your inbox for your confirmation email."
        : "You’re on the list! Watch your inbox for UniTransit updates."
    });
  };
}

const handler = createWaitlistHandler();
handler.createWaitlistHandler = createWaitlistHandler;
handler.normalizeEmail = normalizeEmail;
handler.isValidEmail = isValidEmail;

module.exports = handler;
