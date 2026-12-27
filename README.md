# UniTransit

A responsive landing page and production waitlist backend for campus transport, built for **Vercel + Supabase (Postgres) + Nodemailer (Gmail)** with a password-protected admin dashboard.

No `localStorage` is used anywhere — all signups are stored directly in Postgres.

## Features

- **Waitlist Signup API (`POST /api/waitlist`)**: Validates & normalizes emails, stores unique signups in Postgres (`waitlist_signups`), and automatically sends a branded HTML + text acknowledgment email via Nodemailer.
- **Duplicate Protection**: Re-submitting an existing email returns a friendly confirmation without sending duplicate emails.
- **Admin Dashboard (`/admin`)**: Password-protected view (`ADMIN_PASSWORD`) to see all waitlist emails, confirmation email status, live search, and one-click CSV export (`GET /api/admin/waitlist?format=csv`).

## 1. Set up Supabase (Database)

1. Create a free project at [supabase.com](https://supabase.com).
2. In your Supabase project, go to **Connect** (or **Project Settings → Database**) and copy the **Transaction pooler** PostgreSQL URI (port `6543`). Replace `[YOUR-PASSWORD]` with your database password.
3. *(Optional)* Run `schema.sql` in **Supabase → SQL Editor** — or skip this step because the API automatically creates the `waitlist_signups` table on the first request.

You can view signups either in **Supabase → Table Editor → `waitlist_signups`** or at your live `/admin` page.

## 2. Set up Gmail App Password (Nodemailer)

1. Go to [myaccount.google.com/security](https://myaccount.google.com/security) and enable **2-Step Verification** if it isn't already on.
2. Search for **App passwords** (or open [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)).
3. Create an app password named `UniTransit` and copy the 16-character password.

## 3. Run Locally

```sh
npm install
cp .env.example .env
```

Fill in `.env` with your `DATABASE_URL`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `ADMIN_PASSWORD`, then start the local server:

```sh
npm run dev
```

- Landing page: `http://localhost:3000`
- Admin dashboard: `http://localhost:3000/admin`

## 4. Deploy Live to Vercel

1. Push this repository to GitHub (`.env` is gitignored so your secrets are never committed).
2. Import the repository at [vercel.com/new](https://vercel.com/new) (Framework Preset: **Other**, no build command needed).
3. In Vercel **Project Settings → Environment Variables**, add:
   - `DATABASE_URL` — your Supabase Transaction Pooler URI
   - `GMAIL_USER` — your Gmail address
   - `GMAIL_APP_PASSWORD` — your 16-character Google App Password
   - `ADMIN_PASSWORD` — a strong secret password for `/admin`
   - `MAIL_FROM` *(optional)* — e.g. `UniTransit <your-email@gmail.com>`
4. Deploy (or redeploy after adding env vars).
5. Visit `https://your-domain.vercel.app` to test a signup, and `https://your-domain.vercel.app/admin` to view and export your waitlist emails.

## Checks & Tests

```sh
npm run check
npm test
```
