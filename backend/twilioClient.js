// ---------------------------------------------------------------------------
// Twilio client + a tiny sendWhatsApp() helper.
//
// Everything WhatsApp-related goes through here so the rest of the code doesn't
// need to know about Twilio specifics.
// ---------------------------------------------------------------------------

require('dotenv').config();
const twilio = require('twilio');

const {
  TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN,
  TWILIO_WHATSAPP_NUMBER,
} = process.env;

if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN) {
  console.warn(
    '[twilio] TWILIO_ACCOUNT_SID or TWILIO_AUTH_TOKEN is missing. Fill them in in backend/.env'
  );
}

// The Twilio REST client, authenticated with your account credentials.
const client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);

/**
 * Send a WhatsApp message via the Twilio Sandbox.
 * @param {string} to    Recipient in WhatsApp format, e.g. "whatsapp:+1555...".
 * @param {string} body  The text to send.
 * @returns the Twilio message object (has a `.sid`).
 */
async function sendWhatsApp(to, body) {
  return client.messages.create({
    from: TWILIO_WHATSAPP_NUMBER, // your sandbox number, e.g. whatsapp:+14155238886
    to,
    body,
  });
}

module.exports = { client, sendWhatsApp };
