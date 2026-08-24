// ---------------------------------------------------------------------------
// Standalone outbound-WhatsApp test.
//
// Run this FIRST, before wiring up the full round-trip, to confirm that Twilio
// can send a WhatsApp message to your phone in isolation.
//
//   cd backend
//   npm run send-test
//   # or with a custom message:
//   node scripts/send-test-message.js "Hello from my backend"
//
// Requirements:
//   - backend/.env filled in (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN,
//     TWILIO_WHATSAPP_NUMBER, MY_WHATSAPP_NUMBER).
//   - Your phone (MY_WHATSAPP_NUMBER) has joined the Twilio WhatsApp Sandbox.
// ---------------------------------------------------------------------------

require('dotenv').config();
const { sendWhatsApp } = require('../twilioClient');

const to = process.env.MY_WHATSAPP_NUMBER;
// Use the message passed on the command line, or a default.
const body =
  process.argv.slice(2).join(' ') ||
  'Test message from your AI chatbot backend. If you can read this, outbound WhatsApp works! ✅';

async function main() {
  if (!to) {
    console.error('MY_WHATSAPP_NUMBER is not set in backend/.env');
    process.exit(1);
  }

  console.log(`Sending WhatsApp to ${to} ...`);
  try {
    const msg = await sendWhatsApp(to, body);
    console.log(`Sent! Twilio message SID: ${msg.sid}`);
    console.log('Check your phone — the WhatsApp message should arrive shortly.');
  } catch (err) {
    console.error('Failed to send WhatsApp message:');
    console.error(err.message || err);
    console.error(
      '\nCommon causes: phone has not joined the sandbox, wrong TWILIO_* values, ' +
        'or MY_WHATSAPP_NUMBER missing the "whatsapp:" prefix.'
    );
    process.exit(1);
  }
}

main();
