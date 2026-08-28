# Deployment Guide — Render + Stripe

This project deploys as **4 Render resources** via the included Blueprint (`render.yaml`):

| Resource | Type | Purpose |
|---|---|---|
| `airesume-api` | Web Service (Docker) | Express API + BullMQ workers, `/health` check |
| `airesume-web` | Web Service (Node) | Next.js frontend |
| `airesume-db` | Postgres | Prisma database |
| `airesume-redis` | Key Value (Redis) | BullMQ queues + caches (`noeviction` — required) |

---

## 1. Prerequisites

1. Push this repo to GitHub (Render deploys from Git).
2. Stripe account (test mode is fine to start): https://dashboard.stripe.com
3. Groq API key: https://console.groq.com

## 2. Stripe Setup (do this first — you need the Price IDs)

1. Go to **Stripe Dashboard → Product catalog → Add product**
   - Name: `Pro`
   - Add **two recurring prices**: monthly (e.g. $96.00/mo) and yearly (e.g. $392.00/yr).
     > Prices are stored in **cents** in the DB (`priceMonthly: 9600` = $96.00) — make the
     > Stripe price match.
2. Copy the two `price_...` IDs — these go into `STRIPE_PRO_MONTHLY_PRICE_ID` /
   `STRIPE_PRO_YEARLY_PRICE_ID`.
3. Copy your **Secret key** (`sk_test_...` / `sk_live_...`) from
   **Developers → API keys**.

### Webhook endpoint

1. **Developers → Webhooks → Add endpoint**
   - URL: `https://<your-api-service>.onrender.com/api/v1/webhooks/stripe`
   - Events:
     - `checkout.session.completed`
     - `invoice.paid`
     - `invoice.payment_failed`
     - `customer.subscription.updated`
     - `customer.subscription.deleted`
2. Copy the **Signing secret** (`whsec_...`) → `STRIPE_WEBHOOK_SECRET`.

> ⚠️ The webhook secret is **mode-specific** (test vs live). Re-create the endpoint
> when you switch to live keys.

## 3. Deploy via Blueprint

1. Render Dashboard → **New → Blueprint** → select this repo.
2. Render reads `render.yaml` and provisions all 4 resources. The first deploy of
   `airesume-api` may **fail** — that's expected: the `sync: false` secrets aren't
   set yet.
3. Open `airesume-api` → **Environment** and set:

   | Key | Value |
   |---|---|
   | `API_BASE_URL` | `https://airesume-api.onrender.com` |
   | `FRONTEND_URL` | `https://airesume-web.onrender.com` — **must match the frontend URL exactly** (CORS + Stripe redirects) |
   | `STRIPE_SECRET_KEY` | from step 2 |
   | `STRIPE_WEBHOOK_SECRET` | from step 2 |
   | `STRIPE_PRO_MONTHLY_PRICE_ID` | `price_...` |
   | `STRIPE_PRO_YEARLY_PRICE_ID` | `price_...` |
   | `GROQ_API_KEY` | your Groq key |
   | `RESEND_API_KEY` | your Resend key (optional) |
   | `EMAIL_FROM` | verified sender address |
   | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth creds (optional) |

   (`DATABASE_URL`, `REDIS_URL`, and the JWT secrets are auto-wired by the blueprint.)

4. Open `airesume-web` → **Environment** and set:
   - `NEXT_PUBLIC_API_URL` = `https://airesume-api.onrender.com/api/v1`
   - `NEXT_PUBLIC_GOOGLE_CLIENT_ID` = your Google client ID (optional)
5. **Manual Deploy → Deploy latest commit** for both services.

## 4. Verify

- `GET https://<api>.onrender.com/health` → `{"status":"ok",...}`
- Frontend loads and login works (CORS OK).
- Dashboard → **Settings → Upgrade** → Stripe Checkout opens → pay with test card
  `4242 4242 4242 4242` → redirected to `/billing/success` → subscription shows `ACTIVE`.
- Stripe Dashboard → Developers → Webhooks: events show `200 OK`.
- Trigger a test webhook: `stripe listen --forward-to https://<api>.onrender.com/api/v1/webhooks/stripe`

## 5. Notes & gotchas

- **Schema migrations**: the backend runs `npx prisma db push` on boot (no migration
  history needed). Schema changes deploy automatically on next start.
- **Workers**: BullMQ workers run in-process (`START_WORKERS=true`) — fine to start.
  To scale independently, create a separate Render Background Worker with Docker
  runtime, start command `node dist/worker.js`, and set `START_WORKERS=false` on the API.
- **Uploads**: stored on the `uploads` disk mount (1 GB, `starter` plan). The **free**
  web plan doesn't support disks — uploads would be wiped on every deploy.
- **Free tier limits**: Render free Postgres and Redis expire after 30 days; free web
  services spin down after 15 min idle (cold starts, and Stripe webhooks will be slow
  on the first hit). Use Starter plans + Upstash Redis for a production setup.
- **Google OAuth**: add `https://airesume-web.onrender.com` to the authorized
  JavaScript origins in Google Cloud Console.
- **Logs**: Render Dashboard → service → Logs. Watch for
  `Stripe webhook received` on payment.

## 6. Local testing of Stripe

```bash
# terminal 1 — forward webhooks
stripe listen --forward-to localhost:4000/api/v1/webhooks/stripe
# copy the printed whsec_... into backend/.env as STRIPE_WEBHOOK_SECRET

# terminal 2
npm run dev   # backend
npm run dev   # frontend
```
