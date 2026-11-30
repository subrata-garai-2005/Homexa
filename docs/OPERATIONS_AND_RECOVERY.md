# Operations, 1-Year Inactivity Readiness, Backups & Monitoring Runbook

This document defines the production hosting, database lifecycle, security rotation, monitoring, and backup/recovery procedures required for **Homexa** to recover reliably even after **1 year or more of inactivity**.

---

## 1. Hosting Plan Requirements (Render + Cloudflare)

### Render Backend (`render.yaml`)
- **Free Tier Limitation**: Render Free web services spin down after **15 minutes of inactivity**, causing 30–60s cold starts, failed initial requests, and unpredictable restarts. Free-tier instances **cannot** guarantee always-on availability.
- **Configured Production Plan**: `plan: starter` (always-on, $7/month) with `healthCheckPath: /api/ready`.
- **Startup & Shutdown Behavior**:
  - `validateStartupEnv()` checks `MONGO_URI` and `JWT_SECRET` at boot.
  - `GET /health` and `GET /api/health` report process liveness (`200 OK`).
  - `GET /ready` and `GET /api/ready` verify MongoDB `readyState === 1` (`200 OK` when ready, `503` when DB is disconnected).
  - `SIGTERM` / `SIGINT` handlers drain active HTTP connections and close MongoDB gracefully.

### Cloudflare Pages + Worker (`worker.js`, `wrangler.toml`)
- Serves static React SPA globally via CDN with automatic Universal SSL.
- `worker.js` proxies `/api/*` and crawler prerendering to `BACKEND_URL`:
  - Preserves visitor IP via `X-Homexa-Client-IP`.
  - Retries safe `GET`/`HEAD` requests once on `502`/`503`/`504`.
  - Converts non-JSON upstream error pages into clean JSON responses.
  - Reflects `Origin` with `Access-Control-Allow-Credentials: true` so `HttpOnly` refresh cookies work on same-origin `/api/auth/*`.

---

## 2. MongoDB Atlas Reliability & Backup Policy

### Cluster Tier & Auto-Pause Warning
- **M0 Free Tier Limitation**: MongoDB Atlas M0 clusters **automatically pause after 30–60 days with zero connections**, requiring manual resume in the Atlas UI and providing no automated continuous backups.
- **Recommended Production Tier**: **MongoDB Atlas M2 / M10+ Dedicated** (never auto-pauses; supports automated Cloud Backups).

### Mongoose Connection Configuration (`Backend/src/config/db.js`)
- `serverSelectionTimeoutMS`: `15000` (configurable)
- `socketTimeoutMS`: `45000`
- `connectTimeoutMS`: `15000`
- `heartbeatFrequencyMS`: `10000`
- `maxPoolSize`: `10`, `minPoolSize`: `2` in production (`0` in dev)
- Exponential backoff reconnect with random jitter (`3s` up to `30s`) on initial failure or `disconnected` event.
- `withReadRetry` safely retries transient network errors **only on idempotent reads** (never on writes).

### Automated Backups & Restore Testing
1. **Enable Cloud Backups in MongoDB Atlas (M10+)**:
   - **Continuous / Scheduled Snapshots**: Daily snapshots retained for 7–30 days; weekly snapshots retained for 4 weeks; monthly snapshots retained for 12 months.
   - **Point-in-Time Restore (PITR)**: Enable oplog-based PITR window (at least 24 hours).
2. **Pre-Migration / Pre-Delete Rule**:
   - **Never** run destructive migrations or bulk deletions on production without taking an on-demand Atlas snapshot first and verifying it is `Completed`.
3. **Quarterly Restore Verification Drill**:
   - Restore the latest snapshot into a **separate staging cluster** (`homexa-staging-restore`).
   - Verify document counts across `users`, `properties`, `bookings`, `refreshtokens`, and `paymentwebhooklogs`.
   - Confirm application readiness (`GET /api/ready` returns `200`) and smoke-test property listings and auth refresh against the staging restore.

---

## 3. One-Year Inactivity Audit Checklist

Items that can expire or fail over a 12-month period without intervention:

| Component | Behavior Over 1 Year | Automated Mitigation / Action Required |
| :--- | :--- | :--- |
| **Access JWT** | Expires every `15m` (`JWT_ACCESS_EXPIRE`) | Automatically refreshed in-memory via `POST /api/auth/refresh` (single-flight lock). |
| **Refresh Token** | Expires after `30d` (`REFRESH_TOKEN_TTL_DAYS`), rotates on use | Stored hashed (SHA-256) in MongoDB with TTL cleanup; if expired after 1 year, user is cleanly redirected to `/login` with an expiration notice. |
| **MongoDB Atlas M0** | Auto-pauses after 30–60 days idle | Upgrade to **M2/M10+** to prevent auto-pause, or keep an active `/api/ready` monitor. |
| **Render Free Tier** | Spins down after 15 min idle | Use `plan: starter` (`render.yaml`) for always-on hosting. |
| **TLS Certificates** | Cloudflare Edge Universal SSL auto-renews | Verify Cloudflare SSL/TLS mode is **Full (Strict)**; Render manages origin certs automatically. |
| **Custom Domain DNS** | Annual registrar renewal | Enable **domain auto-renew** + valid payment method at registrar. |
| **Billing (Render / Atlas / Cloudflare)** | Card expiry within 1 year | Ensure billing contact email is monitored and payment cards are valid. |
| **Third-Party Keys** (`RAZORPAY_*`, `IMAGEKIT_*`, `SMTP_*`, `OPENAI_API_KEY`) | API keys or Gmail App Passwords may be revoked or rate/plan-changed | Do not assume third-party credentials stay active indefinitely — test `/api/ready`, Razorpay order creation, ImageKit upload, and SMTP delivery periodically. |

---

## 4. Monitoring & Alerting Setup

### Endpoints to Monitor & Keep-Alive
- **Readiness Monitor (Primary)**: `GET https://<your-backend>.onrender.com/api/ready`
  - Interval: every 5–12 minutes via **UptimeRobot**, **Better Stack**, **cron-job.org**, or **Cloudflare Health Checks**.
  - Keeps Render Free Tier warm and prevents MongoDB Atlas M0 from auto-pausing after 30–60 days idle (recommended even alongside [`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml), since GitHub pauses scheduled Actions if a repository has no commits for 60 days).
  - Alert if HTTP status != `200` (catches both server outage and MongoDB disconnection).
- **End-to-End Frontend Proxy Check**: `GET https://<your-site>.pages.dev/api/ready`
  - Confirms Cloudflare Pages Worker + Render Backend + MongoDB Atlas are all healthy end-to-end.

### Webhook Alerts (`ALERT_WEBHOOK_URL`)
Set `ALERT_WEBHOOK_URL` in Render Environment Variables to a Slack or Discord incoming webhook URL. The backend automatically sends throttled alerts (5-minute cooldown per alert key, secrets redacted) on:
- MongoDB disconnect or initial connection failure (`mongodb_disconnected`, `mongodb_connect_failed`)
- Refresh token reuse detection (`token_reuse_*`, severity `critical`)
- Unhandled promise rejections / uncaught exceptions
- HTTP `5xx` server errors
