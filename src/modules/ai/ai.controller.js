import { config } from '../../config/env.js';
import { asyncHandler, fail, ok } from '../../utils/apiResponse.js';
import { stripHtml } from '../../utils/sanitize.js';

const SYSTEM_CONTEXT = `You are ZARKO Sportswear's helpful manufacturing assistant (based in Sialkot, Pakistan, serving schools, clubs, and sportswear brands across 50+ countries with all-inclusive factory-direct uniforms).
Facts:
- Minimum Order Quantity (MOQ): MOQ 10 sets or pieces — order even 1 piece if that is all you need, and reorders also carry zero minimum. Volume discounts run across 6 tiers: 1–20, 21–50, 51–100, 101–200, 201–500, and 501–1000 pieces.
- All-Inclusive Pricing: Every quoted USD price includes fabric, cut and sew, decoration (names, numbers, logos), private labelling, packaging, free express shipping, and import duty (zero separate freight, duty, design, or setup charges).
- Mockups: Free digital mockups within 12 hoursours with unlimited revisions until approved, and zero design or setup fees.
- Turnaround: Sample 10 days (at the 1–20 price, credited in full against the bulk order); Bulk 15–25 days after mockup approval.
- Shipping: Free express shipping on every order (MOQ 10 sets, duty paid — no surprise bill on delivery). Transit 4–7 days via DHL, FedEx, or UPS across 50+ countries.
- Payment & Quotes: 50% deposit, 50% before dispatch (orders under $500 paid in full upfront). Quotes remain valid for 30 days.
- Fabrics: 150–180 GSM moisture-wicking polyester knit, 220–260 GSM tackle football/hockey double knit, 280 GSM poly-spandex wrestling singlets, 280–320 GSM rugby collision blend.
- Direct Contact: WhatsApp +92 303 9200750, Email zarkosportswear@gmail.com.
Keep replies concise, direct, honest, and grounded in these manufacturing facts.`;

/**
 * Server-side Gemini AI proxy so API credentials are never exposed in browser bundles.
 */
export const chatWithAi = asyncHandler(async (req, res) => {
  const prompt = stripHtml(req.body?.message || req.body?.prompt || '');
  if (!prompt) return fail(res, 400, 'Message is required', 'VALIDATION_ERROR');

  if (!config.geminiApiKey) {
    return ok(res, {
      reply:
        'There is MOQ 10 sets or pieces (order 10 sets), with free 12 hours digital mockups and free 4–7 day express duty-paid shipping. Reach us on WhatsApp +92 303 9200750 or request a quote via /contact.',
      fallback: true,
    });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_CONTEXT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 350 },
    }),
  });

  if (!response.ok) {
    return ok(res, {
      reply:
        'Please message our Sialkot production desk on WhatsApp (+92 303 9200750) or submit your roster on the Contact page for a free 12 hours mockup and all-inclusive USD quote.',
      fallback: true,
    });
  }

  const json = await response.json();
  const reply =
    json?.candidates?.[0]?.content?.parts?.[0]?.text ||
    'Submit your team colors and roster count on the Contact page for a free 12 hours digital mockup with zero setup fees.';

  return ok(res, { reply });
});
