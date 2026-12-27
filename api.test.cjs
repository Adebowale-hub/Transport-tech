const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createWaitlistHandler } = require("./api/waitlist");
const { createAdminWaitlistHandler, formatCsv } = require("./api/admin/waitlist");
const { buildTransportConfig, buildAcknowledgmentMessage } = require("./api/_lib/mailer");

function createMockRes() {
  const headers = {};
  let body = "";
  return {
    statusCode: 200,
    headers,
    setHeader(key, value) { headers[key.toLowerCase()] = value; },
    end(chunk) { if (chunk !== undefined) body += String(chunk); },
    get body() { return body; },
    json() { return JSON.parse(body); }
  };
}

test("POST /api/waitlist rejects non-POST methods", async () => {
  const handler = createWaitlistHandler({});
  const res = createMockRes();
  await handler({ method: "GET" }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.allow, "POST");
});

test("POST /api/waitlist validates email format", async () => {
  const handler = createWaitlistHandler({
    addWaitlistEmail: async () => { throw new Error("Should not hit DB"); }
  });
  const res = createMockRes();
  await handler({ method: "POST", body: { email: "not-an-email" } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.json().ok, false);
});

test("POST /api/waitlist saves new email, sends acknowledgment, and marks sent", async () => {
  const calls = [];
  const handler = createWaitlistHandler({
    addWaitlistEmail: async (email) => {
      calls.push(["db:add", email]);
      return { inserted: true, signup: { id: 1, email, welcome_email_sent: false } };
    },
    sendWaitlistAcknowledgment: async (email) => {
      calls.push(["mail:send", email]);
    },
    markWelcomeEmailSent: async (email) => {
      calls.push(["db:markSent", email]);
    }
  });

  const res = createMockRes();
  await handler({ method: "POST", body: { email: "  Student@University.EDU " } }, res);
  assert.equal(res.statusCode, 201);
  assert.deepEqual(calls, [
    ["db:add", "student@university.edu"],
    ["mail:send", "student@university.edu"],
    ["db:markSent", "student@university.edu"]
  ]);
  const payload = res.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.alreadyRegistered, false);
  assert.equal(payload.emailSent, true);
});

test("POST /api/waitlist handles duplicate signups without re-sending email", async () => {
  let mailCalled = false;
  const handler = createWaitlistHandler({
    addWaitlistEmail: async () => ({ inserted: false, signup: null }),
    sendWaitlistAcknowledgment: async () => { mailCalled = true; }
  });

  const res = createMockRes();
  await handler({ method: "POST", body: { email: "student@university.edu" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(mailCalled, false);
  assert.equal(res.json().alreadyRegistered, true);
});

test("POST /api/waitlist still succeeds if Nodemailer fails after DB insert", async () => {
  const errors = [];
  const handler = createWaitlistHandler({
    addWaitlistEmail: async (email) => ({ inserted: true, signup: { id: 2, email } }),
    sendWaitlistAcknowledgment: async () => { throw new Error("SMTP auth error"); },
    markWelcomeEmailSent: async () => { throw new Error("Should not mark sent"); },
    logger: { error: (...args) => errors.push(args) }
  });

  const res = createMockRes();
  await handler({ method: "POST", body: { email: "rider@campus.edu" } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().ok, true);
  assert.equal(res.json().emailSent, false);
  assert.equal(errors.length, 1);
});

test("GET /api/admin/waitlist rejects missing or wrong password", async () => {
  const handler = createAdminWaitlistHandler({
    getAdminPassword: () => "super-secret",
    listWaitlistSignups: async () => []
  });

  const res1 = createMockRes();
  await handler({ method: "GET", headers: {} }, res1);
  assert.equal(res1.statusCode, 401);

  const res2 = createMockRes();
  await handler({ method: "GET", headers: { authorization: "Bearer wrong" } }, res2);
  assert.equal(res2.statusCode, 401);
});

test("GET /api/admin/waitlist returns signups JSON and CSV when authorized", async () => {
  const sampleRows = [
    { id: 2, email: "second@uni.edu", welcome_email_sent: true, created_at: "2026-12-27T12:00:00.000Z" },
    { id: 1, email: "first@uni.edu", welcome_email_sent: false, created_at: "2026-12-27T11:00:00.000Z" }
  ];
  const handler = createAdminWaitlistHandler({
    getAdminPassword: () => "super-secret",
    listWaitlistSignups: async () => sampleRows
  });

  const jsonRes = createMockRes();
  await handler(
    { method: "GET", url: "/api/admin/waitlist", headers: { authorization: "Bearer super-secret" } },
    jsonRes
  );
  assert.equal(jsonRes.statusCode, 200);
  assert.equal(jsonRes.json().count, 2);
  assert.equal(jsonRes.json().signups[0].email, "second@uni.edu");

  const csvRes = createMockRes();
  await handler(
    { method: "GET", url: "/api/admin/waitlist?format=csv", headers: { authorization: "Bearer super-secret" } },
    csvRes
  );
  assert.equal(csvRes.statusCode, 200);
  assert.match(csvRes.headers["content-type"], /text\/csv/);
  assert.match(csvRes.body, /second@uni\.edu,true,2026-12-27T12:00:00\.000Z/);
});

test("formatCsv neutralizes formula-prefixed cells", () => {
  const csv = formatCsv([
    { id: 1, email: "=cmd@evil.com", welcome_email_sent: true, created_at: "2026-12-27T00:00:00.000Z" }
  ]);
  assert.match(csv, /'=cmd@evil\.com/);
});

test("mailer strips spaces from Gmail App Password and builds acknowledgment content", () => {
  const cfg = buildTransportConfig({
    GMAIL_USER: "unitransit@gmail.com",
    GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop"
  });
  assert.equal(cfg.options.host, "smtp.gmail.com");
  assert.equal(cfg.options.port, 587);
  assert.equal(cfg.options.auth.pass, "abcdefghijklmnop");

  const msg = buildAcknowledgmentMessage("alex@university.edu");
  assert.match(msg.subject, /UniTransit/);
  assert.match(msg.html, /alex@university\.edu/);
  assert.match(msg.text, /UniTransit/);
});
