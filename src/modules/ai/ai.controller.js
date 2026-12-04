import { config } from '../../config/env.js';
import { asyncHandler, fail, ok } from '../../utils/apiResponse.js';
import { stripHtml } from '../../utils/sanitize.js';

const SYSTEM_CONTEXT = `You are ZARKO Sportswear's helpful manufacturing assistant (based in Sialkot, Pakistan, serving US schools, colleges, clubs, and sportswear brands with DDP door-to-door air delivery).
Facts:
- Minimum Order Quantity (MOQ): 15 units for first-time team orders; no minimum for mid-season replacement reorders.
- Mockups: Free digital mockups within 12 hours with unlimited edits.
- Turnaround: Sample 5-7 days; Bulk 14-21 days.
- Fabrics: 160-180 GSM moisture-wicking polyester knit, 220-260 GSM tackle football double knit, 280 GSM poly-spandex wrestling/compression singlets.
- Decoration: Dye sublimation, tackle twill applique, satin/3D embroidery, and screen printing.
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
        'Our factory team builds custom uniforms from 15 units minimum with free 12-hour mockups and DDP delivery to your door. Reach us directly on WhatsApp at +92 303 9200750 or request a quote via /contact.',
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
        'Please message our Sialkot production desk on WhatsApp (+92 303 9200750) or submit your roster on the Contact page for a 12-hour mockup and DDP landed quote.',
      fallback: true,
    });
  }

  const json = await response.json();
  const reply =
    json?.candidates?.[0]?.content?.parts?.[0]?.text ||
    'Submit your team colors and roster count on the Contact page for a free 12-hour digital mockup.';

  return ok(res, { reply });
});
