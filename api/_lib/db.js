const { Pool } = require("pg");

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS waitlist_signups (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    welcome_email_sent BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_waitlist_signups_created_at
    ON waitlist_signups (created_at DESC);
`;

const state = globalThis.__unitransitDb || (globalThis.__unitransitDb = {
  pool: null,
  schemaPromise: null
});

function shouldUseSsl(connectionString) {
  if (/sslmode=disable/i.test(connectionString)) return false;
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
      return false;
    }
  } catch {
    // Fall back to enabling SSL for non-standard remote connection strings.
  }
  return true;
}

function getPool() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }
  if (!state.pool) {
    state.pool = new Pool({
      connectionString,
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : false
    });
  }
  return state.pool;
}

async function ensureSchema(pool = getPool()) {
  if (!state.schemaPromise) {
    state.schemaPromise = pool.query(SCHEMA_SQL).catch((err) => {
      state.schemaPromise = null;
      throw err;
    });
  }
  await state.schemaPromise;
}

async function addWaitlistEmail(email) {
  const pool = getPool();
  await ensureSchema(pool);
  const result = await pool.query(
    `INSERT INTO waitlist_signups (email)
     VALUES ($1)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email, welcome_email_sent, created_at`,
    [email]
  );
  if (result.rows.length === 0) {
    return { inserted: false, signup: null };
  }
  return { inserted: true, signup: result.rows[0] };
}

async function markWelcomeEmailSent(email) {
  const pool = getPool();
  await ensureSchema(pool);
  await pool.query(
    `UPDATE waitlist_signups
     SET welcome_email_sent = TRUE
     WHERE email = $1`,
    [email]
  );
}

async function listWaitlistSignups() {
  const pool = getPool();
  await ensureSchema(pool);
  const result = await pool.query(
    `SELECT id, email, welcome_email_sent, created_at
     FROM waitlist_signups
     ORDER BY created_at DESC`
  );
  return result.rows;
}

module.exports = {
  SCHEMA_SQL,
  shouldUseSsl,
  getPool,
  ensureSchema,
  addWaitlistEmail,
  markWelcomeEmailSent,
  listWaitlistSignups
};
