// Waitlist API endpoint. Defaults to the built-in serverless route (/api/waitlist).
// Must accept POST JSON { "email": "..." } and return a 2xx status on success.
window.UNITRANSIT_CONFIG = { waitlistEndpoint: "/api/waitlist" };
