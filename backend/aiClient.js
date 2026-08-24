// ---------------------------------------------------------------------------
// The AI "bot" layer.
//
// askBot(customerMessage) sends the question to Claude with a system prompt
// describing our hardcoded test business. Claude answers from those facts, OR —
// if it can't answer — replies with the token "ESCALATE", which tells the
// backend to hand off to a human over WhatsApp.
//
// This is the piece that makes the product an "AI chatbot": the bot tries
// first, and only escalates when it genuinely can't help.
// ---------------------------------------------------------------------------

require('dotenv').config();
const Anthropic = require('@anthropic-ai/sdk');

// Reads ANTHROPIC_API_KEY from the environment (backend/.env).
const client = new Anthropic();

// Everything the bot is allowed to know about our one test business.
// Questions answerable from these facts get an answer; anything else escalates.
const SYSTEM_PROMPT = `You are the friendly virtual assistant for "Acme Hair Studio", a small hair salon.

Answer customer questions using ONLY the facts below. Keep answers short and warm (1-3 sentences).

FACTS YOU KNOW:
- Hours: Monday to Saturday, 9am to 6pm. Closed Sundays.
- Location: 123 Main Street.
- Services offered: haircuts, coloring, and styling.
- Prices: a haircut is $40; coloring starts from $80.
- Booking: customers can walk in, or call ahead to reserve a time.

If the customer asks something you CANNOT answer from these facts — for example
same-day availability, a specific stylist's schedule, a custom price quote, or
anything not listed above — do NOT guess. Reply with exactly this single token
and nothing else:
ESCALATE

Do not include internal or system XML tags in your response.`;

/**
 * Ask the bot to handle a customer message.
 * @param {string} customerMessage
 * @returns {Promise<{escalate: boolean, answer?: string}>}
 */
async function askBot(customerMessage) {
  const response = await client.messages.create({
    // Cheapest model: Claude Haiku 4.5 ($1/$5 per 1M tokens — ~5x cheaper than Opus).
    // Note: Haiku 4.5 does NOT support the `effort` parameter, so we omit it.
    model: 'claude-haiku-4-5',
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: customerMessage }],
  });

  // Collect the text from the response (there may be several text blocks).
  const text = response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim();

  // The bot signals "I can't help" with the exact token ESCALATE.
  if (text.toUpperCase() === 'ESCALATE') {
    return { escalate: true };
  }

  return { escalate: false, answer: text };
}

module.exports = { askBot };
