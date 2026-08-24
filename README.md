# WhatsApp ↔ Live-Chat Widget (POC)

A proof-of-concept that proves one round-trip end to end:

```

URL	What it is
http://localhost:5500	The widget — the customer chat page you click "Escalate" on
http://localhost:3000/health	The backend health check (confirms the API is up)
http://localhost:4040	ngrok inspector — watch WhatsApp replies hit your backend live
https://nonalliterative-descriptively-charli.ngrok-free.dev/api/whatsapp-webhook	Your fixed public webhook — the one line Twilio needs (set once)
```

> A customer clicks **Escalate to human** in a website chat widget → the backend
> sends the question to the business owner over **WhatsApp** (Twilio Sandbox) →
> the owner replies on WhatsApp → the reply appears **live in the widget** via
> **Supabase Realtime** — no page refresh.

Deliberately tiny: **one hardcoded test client**, no auth, no styling, no
dashboard. Just the pipe.

```
widget ──POST /api/escalate──▶ backend ──Twilio──▶ owner's WhatsApp
   ▲                                                       │
   │ Supabase Realtime (UPDATE)   Twilio webhook           │ reply
   └──────────── Supabase ◀── POST /api/whatsapp-webhook ◀─┘
```

## Project structure

```
start.sh                       One command to launch everything (see below)
/backend
  server.js                    Express API: /api/escalate + /api/whatsapp-webhook
  twilioClient.js              Twilio client + sendWhatsApp() helper
  supabaseClient.js            Supabase client (anon key, for the POC)
  scripts/send-test-message.js Standalone outbound-WhatsApp test
  db/schema.sql                SQL to create the "escalations" table
  .env.example                 Required environment variables (copy to .env)
/widget
  index.html                   Bare test page (no styling)
```

---

## ▶️ Running it again later (the easy way)

Once you've done the one-time setup below (`.env` filled in, Supabase table
created, phone joined the Twilio sandbox), you don't need to remember folders or
juggle terminals. From the project root just run:

```bash
./start.sh
```

That single command:
- frees ports 3000 / 5500 if an old run left them busy,
- starts the **backend** at http://localhost:3000,
- starts the **widget** at http://localhost:5500,
- starts **ngrok** and shows its public URL.

Then, **every run**, do the one manual step ngrok forces on the free plan:

1. Copy ngrok's **`Forwarding`** https URL (shown in the terminal, e.g.
   `https://abc123.ngrok-free.app`).
2. Paste it **+ `/api/whatsapp-webhook`** into Twilio → **Messaging → Try it out
   → Send a WhatsApp message → Sandbox settings → "When a message comes in"**
   (method **POST**), and **Save**.
   > ⚠️ ngrok's free URL changes on every run, so this re-paste is needed each
   > time. (Want to avoid it? ngrok's free plan includes one *static domain* —
   > claim one and run `ngrok http --url=<your-domain> 3000`.)

Open http://localhost:5500, click **Escalate to human**, reply on WhatsApp, and
watch it appear live. Press **Ctrl+C** in the `start.sh` terminal to stop
everything at once.

Watch requests arrive in real time at ngrok's inspector: http://localhost:4040

---

## Prerequisites

- **Node.js 18+** (uses `fetch` and `crypto.randomUUID`)
- A **Twilio** account with the WhatsApp Sandbox enabled
- A **Supabase** project (free tier is fine)
- **ngrok** (or similar) to expose your local backend to Twilio's webhook

---

## Step 1 — Install & configure the backend

```bash
cd backend
npm install
cp .env.example .env      # then fill in .env (see "Filling in .env" below)
```

## Step 2 — Create the Supabase table

1. In your Supabase project, open **SQL Editor → New query**.
2. Paste the entire contents of [`backend/db/schema.sql`](backend/db/schema.sql)
   and click **Run**. This creates the `escalations` table and adds it to the
   Realtime publication.

### Enable Realtime in the dashboard (belt-and-suspenders)

The SQL already runs `alter publication supabase_realtime add table ...`, but
you can also verify/enable it from the UI:

1. Go to **Database → Replication** (or **Database → Publications**).
2. Open the **`supabase_realtime`** publication.
3. Make sure **`escalations`** is toggled **on** (insert/update/delete).

> Table columns: `id` (uuid PK), `session_id` (text), `customer_message` (text),
> `owner_reply` (text, nullable), `status` (text, default `pending`),
> `created_at` / `updated_at` (timestamptz, default `now()`).

## Step 3 — Test outbound WhatsApp in isolation (do this first!)

Before the full round-trip, confirm Twilio can message your phone.

1. In the Twilio Console: **Messaging → Try it out → Send a WhatsApp message**.
2. From **your phone**, send the `join <two-words>` code shown there to the
   sandbox number. This opts your number into the sandbox.
3. Then run:

```bash
cd backend
npm run send-test
# or a custom message:
node scripts/send-test-message.js "Hello from my backend"
```

Your phone should receive a WhatsApp message. If not, re-check the join step and
your `TWILIO_*` values.

## Step 4 — Start the backend

```bash
cd backend
npm start        # or: npm run dev  (auto-restarts on file changes)
```

You should see `Backend listening on http://localhost:3000`. Visit
<http://localhost:3000/health> to confirm.

## Step 5 — Expose the backend with ngrok & point Twilio at it

Twilio needs a public URL to deliver the owner's replies to your webhook.

```bash
# In a separate terminal:
ngrok http 3000
```

Copy the HTTPS URL ngrok prints, e.g. `https://abc123.ngrok-free.app`, then:

1. Back in Twilio: **Messaging → Try it out → Send a WhatsApp message →
   Sandbox settings**.
2. Find **"When a message comes in"** and set it to:
   `https://abc123.ngrok-free.app/api/whatsapp-webhook`
3. Method: **POST**. Save.

> ⚠️ ngrok's free URL changes every restart. If you restart ngrok, update this
> webhook URL again.

## Step 6 — Open the widget

Edit the CONFIG block at the top of [`widget/index.html`](widget/index.html):

```js
const SUPABASE_URL = 'https://YOUR-PROJECT-REF.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY'; // the ANON key
const BACKEND_URL = 'http://localhost:3000';
```

Then open the page. Easiest is to serve it locally:

```bash
cd widget
npx serve .        # or: python3 -m http.server 5500
```

Open the printed URL in your browser.

---

## Step 7 — Test the full round-trip 🎉

With the backend running, ngrok pointed at the webhook, and the widget open:

1. The widget shows a random **session id** and the hardcoded customer message
   *"Do you have same-day slots?"*.
2. Click **Escalate to human**. The widget calls `POST /api/escalate`; the
   backend inserts a `pending` row and WhatsApps you the question.
3. **Check your phone** — a WhatsApp message arrives with the question and
   session id.
4. **Reply on WhatsApp** with any text.
5. Twilio posts your reply to `POST /api/whatsapp-webhook`. The backend logs the
   full payload, writes your reply into the most recent `pending` row, and sets
   `status = 'replied'`.
6. **Watch the widget** — Supabase Realtime pushes the update and your reply
   appears under **"Owner's reply"** instantly.

### Where to look while testing
- **Backend terminal:** the escalation log, the raw incoming webhook payload,
  and which escalation the reply was routed to.
- **Browser dev console:** the realtime channel status and the UPDATE payload.

### Troubleshooting

| Symptom | Likely cause / fix |
|---------|--------------------|
| No WhatsApp on escalate | Phone hasn't joined the sandbox; wrong `TWILIO_*`. Run `npm run send-test`. |
| Reply never hits the backend | Sandbox "when a message comes in" webhook not set to your ngrok URL + `/api/whatsapp-webhook`, or ngrok restarted (URL changed). |
| Webhook logs the reply but widget doesn't update | Realtime not enabled on the table, or wrong `SUPABASE_URL` / anon key in `index.html`. |
| "no pending escalation to match" in logs | The last row was already replied. Reload the widget and escalate again. |

---

## Filling in `.env`

Copy `backend/.env.example` to `backend/.env` and set:

| Variable | Where to get it |
|----------|-----------------|
| `TWILIO_ACCOUNT_SID` | Twilio Console home page. |
| `TWILIO_AUTH_TOKEN` | Twilio Console home page. |
| `TWILIO_WHATSAPP_NUMBER` | The sandbox number, WhatsApp format, e.g. `whatsapp:+14155238886`. |
| `MY_WHATSAPP_NUMBER` | Your phone in WhatsApp format, e.g. `whatsapp:+15551234567` (must have joined the sandbox). |
| `SUPABASE_URL` | Supabase **Settings → API → Project URL**. |
| `SUPABASE_ANON_KEY` | Supabase **Settings → API → anon public** key. |
| `ANTHROPIC_API_KEY` | **console.anthropic.com → Settings → API keys** (`sk-ant-…`). Powers the AI bot; server-only. |
| `PORT` | `3000` (default). |

---

## POC shortcuts (fix before production)
- **Anon key everywhere + RLS disabled** — fine for a throwaway demo. Use the
  service-role key server-side and lock the table with RLS before going live.
- **The webhook doesn't verify Twilio's signature.** Add request validation.
- **Reply matching is "most recent pending."** Map the owner's number / WhatsApp
  thread to a specific session for multiple clients or concurrent chats.
