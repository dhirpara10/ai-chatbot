# Deploying 24/7 (fixed URL, no ngrok)

One cloud service runs the **backend** and serves the **widget**. You get a
permanent HTTPS URL, so Twilio's webhook is set **once** and ngrok is retired.
Supabase and Anthropic are already cloud services — nothing changes there.

We'll use **Render** (free to start, simple env-var handling, deploys from
GitHub). Railway / Fly.io work the same way if you prefer.

---

## Before you start
- A **GitHub** account (to hold the code Render deploys from).
- A **Render** account — sign up at <https://render.com> (GitHub login is fine).
- Your working `backend/.env` values (Twilio, Supabase, Anthropic) — you'll
  paste these into Render's dashboard, not into git.

> 🔒 Your secrets never go into GitHub. `.env` is git-ignored; Render stores the
> values encrypted in its dashboard (that's what `sync: false` in `render.yaml`
> means).

---

## Step 1 — Push the code to GitHub

From the project root:

```bash
cd "/Users/dhruvhirpara/Vibe Code/ai-chatbot-service"
git add backend widget render.yaml README.md DEPLOY.md STRATEGY.pdf .gitignore
git commit -m "Deployable: backend + embeddable widget + Render blueprint"
```

Then create an **empty** repo on GitHub (github.com → New repository, no README),
and push:

```bash
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

> Sanity check: after pushing, open the repo on GitHub and confirm there is **no
> `.env` file** anywhere. If you ever see one, stop and remove it.

---

## Step 2 — Deploy on Render (Blueprint)

1. Render dashboard → **New +** → **Blueprint**.
2. Connect your GitHub and pick the repo. Render reads `render.yaml`
   automatically and shows one service, **ai-chatbot-service**.
3. It prompts for the environment variables (because they're `sync: false`).
   Paste the values from your `backend/.env`:
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_NUMBER`,
     `MY_WHATSAPP_NUMBER`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`
   - `ANTHROPIC_API_KEY`
   - *(optional)* `WIDGET_NAME`, `WIDGET_ACCENT`, `WIDGET_GREETING`
   - **Do NOT set `PORT`** — Render provides it.
4. Click **Apply**. First build takes a few minutes.
5. You'll get a permanent URL like **`https://ai-chatbot-service.onrender.com`**.
   Confirm it's alive: open `https://<your-app>.onrender.com/health`.

---

## Step 3 — Point Twilio at the permanent URL (one time, forever)

Twilio Console → **Messaging → Try it out → Send a WhatsApp message →
Sandbox settings** → **"When a message comes in"**:

```
https://<your-app>.onrender.com/api/whatsapp-webhook
```

Method **POST**, **Save**. This URL never changes again — **ngrok is done.** You
can stop running `start.sh` / ngrok entirely.

---

## Step 4 — Test the live deployment

1. **Demo page:** open `https://<your-app>.onrender.com/widget/` — the chat
   bubble appears; ask about hours/prices.
2. **Escalation:** ask something it can't answer (e.g. "book me at 9am") →
   you get a WhatsApp.
3. **Live reply:** reply on WhatsApp → it appears in the chat as a green bubble.

All three working = you're live 24/7 with no laptop involved.

---

## Step 5 — Put it in front of a real business

1. **Brand it:** set `WIDGET_NAME`, `WIDGET_ACCENT`, `WIDGET_GREETING` in Render's
   env vars, and edit the business's facts in `backend/aiClient.js`
   (`SYSTEM_PROMPT`). Push → Render auto-redeploys.
2. **Give them one line** to paste into their website:

   ```html
   <script src="https://<your-app>.onrender.com/widget/widget.js"></script>
   ```

That's the whole install. It works on any site, any device.

---

## ⚠️ Important notes

- **Free tier sleeps.** Render's free plan spins down after ~15 min idle, so the
  *first* message after a quiet period takes ~50s (cold start). Fine for testing,
  **not** for a real business. To be genuinely always-on, upgrade that service to
  Render's **Starter plan (~$7/mo)**. (Fly.io's free allowance also stays warm.)
- **Rotate exposed keys.** If any key was pasted in plaintext during setup,
  rotate it (Twilio, Supabase, Anthropic dashboards) before going live.
- **Twilio Sandbox is still test-only** — customers must send the `join <code>`
  message first. For real public customers, apply for an approved **WhatsApp
  Business sender** later (separate Twilio process).
- **CORS is open** (`app.use(cors())`) so the widget works from any customer
  domain. Before scaling to many clients, you'll want to lock this down.
