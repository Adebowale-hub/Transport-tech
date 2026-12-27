require("dotenv").config();

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const waitlistHandler = require("./api/waitlist");
const adminWaitlistHandler = require("./api/admin/waitlist");

const STATIC_FILES = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
  "/admin": { file: "admin.html", type: "text/html; charset=utf-8", noStore: true },
  "/admin.html": { file: "admin.html", type: "text/html; charset=utf-8", noStore: true },
  "/styles.css": { file: "styles.css", type: "text/css; charset=utf-8" },
  "/app.js": { file: "app.js", type: "application/javascript; charset=utf-8" },
  "/config.js": { file: "config.js", type: "application/javascript; charset=utf-8" },
  "/campus-ride.svg": { file: "campus-ride.svg", type: "image/svg+xml" }
};

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const pathname = url.pathname;

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    try {
      if (pathname === "/api/waitlist") {
        await waitlistHandler(req, res);
        return;
      }
      if (pathname === "/api/admin/waitlist") {
        await adminWaitlistHandler(req, res);
        return;
      }

      if (req.method !== "GET" && req.method !== "HEAD") {
        res.statusCode = 405;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Method Not Allowed");
        return;
      }

      const entry = STATIC_FILES[pathname];
      if (!entry) {
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Not Found");
        return;
      }

      const fullPath = path.join(__dirname, entry.file);
      const content = await fs.promises.readFile(fullPath);
      res.statusCode = 200;
      res.setHeader("Content-Type", entry.type);
      if (entry.noStore) {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
      }
      res.end(req.method === "HEAD" ? undefined : content);
    } catch (err) {
      console.error("Server error:", err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ ok: false, error: "Internal server error." }));
      }
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const server = createServer();
  server.listen(port, () => {
    console.log(`UniTransit dev server running at http://localhost:${port}`);
    console.log(`Admin dashboard available at http://localhost:${port}/admin`);
  });
}

module.exports = { createServer };
