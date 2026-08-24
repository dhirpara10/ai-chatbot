// ---------------------------------------------------------------------------
// Express server — the heart of the POC.
//
// Two endpoints prove the round-trip:
//
//   POST /api/escalate         Called by the widget's "Escalate to human" button.
//                              Inserts a "pending" escalation row into Supabase
//                              and WhatsApps the customer's question to the owner.
//
//   POST /api/whatsapp-webhook Called by Twilio when the owner replies on
//                              WhatsApp. Logs the full payload, then writes the
//                              reply into the most recent "pending" row and flips
//                              its status to "replied". Supabase Realtime pushes
//                              that UPDATE to the widget.
//
// POC simplification: an incoming reply is matched to the most recent pending
// escalation. That's fine for ONE client testing one question at a time.
// ---------------------------------------------------------------------------

require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const { supabase } = require('./supabaseClient');
const { sendWhatsApp } = require('./twilioClient');
const { askBot } = require('./aiClient');

const app = express();
const PORT = process.env.PORT || 3000;
const MY_WHATSAPP_NUMBER = process.env.MY_WHATSAPP_NUMBER;

// Serve the embeddable widget (widget.js, demo page) from the backend, so ANY
// external website can load it cross-origin with a single <script> tag.
app.use('/widget', express.static(path.join(__dirname, '..', 'widget')));

// ---------------------------------------------------------------------------
// Shared helper: create an escalation.
//
// Saves a "pending" row and WhatsApps the question to the owner. Used by both
// the AI chat flow (when the bot can't answer) and the manual escalate route.
// Returns the created row.
// ---------------------------------------------------------------------------
async function createEscalation(session_id, customer_message) {
  const { data: escalation, error: insertError } = await supabase
    .from('escalations')
    .insert({ session_id, customer_message })
    .select()
    .single();

  if (insertError) {
    console.error('Supabase insert error:', insertError);
    throw new Error('Failed to save escalation.');
  }

  const whatsappBody =
    `New customer question (session ${session_id}):\n\n` +
    `"${customer_message}"\n\n` +
    `Reply to this message to answer the customer.`;

  try {
    const msg = await sendWhatsApp(MY_WHATSAPP_NUMBER, whatsappBody);
    console.log(`Escalation ${escalation.id} sent to owner. Twilio SID: ${msg.sid}`);
  } catch (twilioErr) {
    // Don't fail the request if WhatsApp send fails — the row still exists.
    console.error('Twilio send failed:', twilioErr.message || twilioErr);
  }

  return escalation;
}

// --- Middleware -------------------------------------------------------------
app.use(cors()); // let the widget (different origin/port) call this API
app.use(express.json()); // parse JSON bodies (the widget's /api/escalate call)
app.use(express.urlencoded({ extended: false })); // Twilio posts form-encoded webhooks

// Simple health check so you can confirm the server is up in a browser.
app.get('/health', (_req, res) => {
  res.send('AI chatbot backend is running.');
});

// ---------------------------------------------------------------------------
// GET /api/widget-config
//
// The embeddable widget fetches its own settings from here on load, so the
// business only needs a bare <script> tag — no keys or config in their HTML.
// (In a multi-client build this would look up config by a ?client=... id.)
// ---------------------------------------------------------------------------
app.get('/api/widget-config', (_req, res) => {
  res.json({
    name: process.env.WIDGET_NAME || 'Acme Hair Studio',
    accent: process.env.WIDGET_ACCENT || '#0b74de',
    greeting:
      process.env.WIDGET_GREETING ||
      'Hi! I’m the Acme Hair Studio assistant. Ask me about hours, prices, or services.',
    // The anon/publishable Supabase key is safe to expose to the browser.
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseKey: process.env.SUPABASE_ANON_KEY || '',
  });
});

// ---------------------------------------------------------------------------
// POST /api/chat
//
// Body: { "session_id": "abc-123", "message": "What are your hours?" }
//
// The widget calls this for every customer message. The bot tries to answer:
//   - If it can answer  -> { type: "answer", answer: "..." }
//   - If it can't       -> escalate to WhatsApp and return
//                          { type: "escalated", escalation: {...} } so the
//                          widget knows to wait for the owner's live reply.
// ---------------------------------------------------------------------------
app.post('/api/chat', async (req, res) => {
  try {
    const { session_id, message } = req.body;

    if (!session_id || !message) {
      return res
        .status(400)
        .json({ error: 'session_id and message are required.' });
    }

    // 1. Ask the bot.
    const result = await askBot(message);

    // 2a. Bot answered — send it straight back to the widget.
    if (!result.escalate) {
      console.log(`Bot answered session ${session_id}.`);
      return res.json({ type: 'answer', answer: result.answer });
    }

    // 2b. Bot couldn't answer — escalate to the human over WhatsApp.
    console.log(`Bot escalating session ${session_id}: "${message}"`);
    const escalation = await createEscalation(session_id, message);
    return res.json({ type: 'escalated', escalation });
  } catch (err) {
    console.error('Unexpected error in /api/chat:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/escalate
//
// Manual escalation (no bot). Kept for the standalone escalate flow / testing.
// Body: { "session_id": "abc-123", "customer_message": "Do you have same-day slots?" }
// ---------------------------------------------------------------------------
app.post('/api/escalate', async (req, res) => {
  try {
    const { session_id, customer_message } = req.body;

    if (!session_id || !customer_message) {
      return res
        .status(400)
        .json({ error: 'session_id and customer_message are required.' });
    }

    const escalation = await createEscalation(session_id, customer_message);
    return res.status(201).json({ escalation });
  } catch (err) {
    console.error('Unexpected error in /api/escalate:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/whatsapp-webhook
//
// Twilio calls this whenever the owner sends a WhatsApp message to the sandbox.
// Fields we care about:
//   From  -> "whatsapp:+1555..." (the owner)
//   Body  -> the reply text
//
// We log the FULL payload (handy while learning), then attach the reply to the
// most recent pending escalation and mark it "replied".
// ---------------------------------------------------------------------------
app.post('/api/whatsapp-webhook', async (req, res) => {
  // Log the entire incoming payload so you can see exactly what Twilio sends.
  console.log('--- Incoming WhatsApp webhook ---');
  console.log(JSON.stringify(req.body, null, 2));

  const replyText = (req.body.Body || '').trim();

  try {
    if (replyText) {
      // Find the most recent escalation still waiting for an answer.
      const { data: pending, error: findError } = await supabase
        .from('escalations')
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (findError) {
        console.error('Supabase lookup error:', findError);
      } else if (!pending) {
        console.warn('Got a WhatsApp reply but there is no pending escalation to match it to.');
      } else {
        // Write the reply back + flip status to "replied".
        const { error: updateError } = await supabase
          .from('escalations')
          .update({
            owner_reply: replyText,
            status: 'replied',
            updated_at: new Date().toISOString(),
          })
          .eq('id', pending.id);

        if (updateError) {
          console.error('Supabase update error:', updateError);
        } else {
          console.log(`Reply routed to escalation ${pending.id} (session ${pending.session_id}).`);
        }
      }
    }
  } catch (err) {
    console.error('Unexpected error handling webhook:', err);
  }

  // Always return valid (empty) TwiML so Twilio doesn't retry or show an error.
  res.set('Content-Type', 'text/xml');
  res.send('<Response></Response>');
});

app.listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
});
