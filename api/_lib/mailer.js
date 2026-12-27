const nodemailer = require("nodemailer");

let cachedTransporter = null;
let cachedConfigKey = "";

function buildTransportConfig(env = process.env) {
  const user = env.GMAIL_USER?.trim();
  const rawPass = env.GMAIL_APP_PASSWORD?.trim();
  const pass = rawPass ? rawPass.replace(/\s+/g, "") : "";

  if (!user || !pass) {
    throw new Error("GMAIL_USER and GMAIL_APP_PASSWORD environment variables must be set.");
  }

  const smtpHost = env.SMTP_HOST?.trim();
  if (smtpHost) {
    const port = Number(env.SMTP_PORT || 587);
    const secure = env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465;
    return {
      key: `${smtpHost}:${port}:${secure}:${user}`,
      from: env.MAIL_FROM?.trim() || `UniTransit <${user}>`,
      options: { host: smtpHost, port, secure, auth: { user, pass } }
    };
  }

  return {
    key: `gmail:587:${user}`,
    from: env.MAIL_FROM?.trim() || `UniTransit <${user}>`,
    options: {
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      requireTLS: true,
      family: 4,
      auth: { user, pass }
    }
  };
}

function getTransporter(env = process.env) {
  const config = buildTransportConfig(env);
  if (!cachedTransporter || cachedConfigKey !== config.key) {
    cachedTransporter = nodemailer.createTransport(config.options);
    cachedConfigKey = config.key;
  }
  return { transporter: cachedTransporter, from: config.from };
}

function buildAcknowledgmentMessage(toEmail) {
  const subject = "You’re on the UniTransit Waitlist!";
  const text = [
    "Welcome to UniTransit!",
    "",
    "Thanks for joining the UniTransit early access waitlist.",
    "You’re officially in line and will be among the first to know when tap-and-go campus rides launch.",
    "",
    "What to expect from UniTransit:",
    "- Tap & Go contactless payments",
    "- Works even in low-connectivity areas",
    "- Built specifically for campus buses and student commutes",
    "",
    "No action is needed right now — we’ll email you as soon as early access opens.",
    "",
    "— The UniTransit Team"
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#091426;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f7ff;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#101f35;border:1px solid #263853;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:28px 32px;border-bottom:1px solid #263853;">
        <span style="font-size:22px;font-weight:800;letter-spacing:-0.8px;color:#f4f7ff;">Uni<span style="color:#65a0ff;">Transit</span></span>
      </td>
    </tr>
    <tr>
      <td style="padding:32px;">
        <p style="margin:0 0 12px;font-size:12px;font-weight:700;letter-spacing:1.6px;color:#ffd264;text-transform:uppercase;">Early Access Confirmed</p>
        <h1 style="margin:0 0 16px;font-size:28px;line-height:1.15;color:#f4f7ff;">You’re on the waitlist!</h1>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#c7d4e8;">
          Thanks for signing up with <strong style="color:#f4f7ff;">${escapeHtml(toEmail)}</strong>. You’re first in line to hear when UniTransit launches on campus.
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background-color:#0b182b;border:1px solid #263853;border-radius:12px;">
          <tr>
            <td style="padding:18px 20px;font-size:14px;line-height:1.6;color:#a9b9cf;">
              <strong style="display:block;color:#f4f7ff;margin-bottom:6px;">What’s coming:</strong>
              • Quick contactless Tap &amp; Go payments<br />
              • Designed to work offline on low-connectivity rides<br />
              • Built for campus buses and student commutes
            </td>
          </tr>
        </table>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#a9b9cf;">
          No action is needed right now — watch your inbox for launch updates.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 32px;border-top:1px solid #263853;font-size:12px;color:#91a3bc;">
        UniTransit · Campus mobility, made simple.
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function sendWaitlistAcknowledgment(toEmail, env = process.env) {
  const { transporter, from } = getTransporter(env);
  const { subject, text, html } = buildAcknowledgmentMessage(toEmail);
  return transporter.sendMail({
    from,
    to: toEmail,
    subject,
    text,
    html
  });
}

module.exports = {
  buildTransportConfig,
  buildAcknowledgmentMessage,
  sendWaitlistAcknowledgment
};
