/**
 * Plugin AI proxy route — /api/plugin/analyze
 *
 * Accepts SEO signals from the standalone WordPress plugin, validates the
 * HMAC-signed license key, then proxies the analysis through the server's
 * Gemini key (stored in .env). The API key never leaves the server.
 *
 * Auth: X-License-Key header containing a valid AISEO-... license key.
 */

const express = require('express');
const crypto  = require('crypto');

const router = express.Router();

/**
 * The same secret used to sign keys in class-license.php.
 * Must match License::LICENSE_SECRET in the plugin.
 */
const LICENSE_SECRET = 'ai-seo-2026-change-this-to-your-own-secret';

/**
 * Validate a license key by checking its HMAC signature.
 * Mirrors AISEOOptimizer\License::validate_key() in PHP.
 *
 * Format: AISEO-XXXXX-XXXXX-XXXXX-XXXXX-SIGNATURE (8-char hex sig)
 */
function validateLicenseKey(key) {
  if (!key || typeof key !== 'string') return false;

  key = key.trim().toUpperCase();

  if (!/^AISEO-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{8}$/.test(key)) {
    return false;
  }

  const lastDash = key.lastIndexOf('-');
  const body      = key.slice(0, lastDash);
  const signature = key.slice(lastDash + 1);

  const expected = crypto
    .createHmac('sha256', LICENSE_SECRET)
    .update(body)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  // Constant-time comparison.
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

/**
 * Build the prompt that returns the exact JSON structure the plugin expects.
 */
function buildPluginPrompt(signals) {
  // Annotate each page with its array index so the prompt is unambiguous,
  // but the CRITICAL field the plugin needs is the real WordPress post ID
  // stored in page.id — we surface it explicitly as "wp_post_id".
  const annotatedSignals = {
    ...signals,
    pages: (signals.pages || []).map((page, index) => ({
      ...page,
      array_index: index,
      wp_post_id: page.id, // This is the real WordPress post ID — use this as page_id in issues
    })),
  };

  return (
    'You are an expert SEO auditor. Analyze the provided website signals and return a comprehensive SEO audit. ' +
    'You MUST respond with ONLY valid JSON — no markdown, no explanation, no text outside the JSON object. ' +
    '\n\nCRITICAL — page_id in each issue MUST be the "wp_post_id" value from the page signals ' +
    '(e.g. if the page has wp_post_id=3, set page_id=3). ' +
    'Do NOT use the array_index. Do NOT use 0 unless the actual wp_post_id is 0. ' +
    'For site-wide issues not tied to a specific page, set page_id=null.\n' +
    '\nAUTO-FIXABLE RULES — you MUST follow these exactly:\n' +
    '- If a page has no meta description (meta_desc_length = 0): set fix_type="meta_description", auto_fixable=true, and write a real optimized meta description in fix_value (150-160 chars).\n' +
    '- If a page has a poor or missing SEO title: set fix_type="seo_title", auto_fixable=true, and write a real optimized title in fix_value (50-60 chars).\n' +
    '- If an image is missing alt text: set fix_type="alt_text", auto_fixable=true, write descriptive alt text in fix_value.\n' +
    '- If sitemap is missing: set fix_type="sitemap", auto_fixable=true, fix_value=null.\n' +
    '- If permalink structure is plain or uses ?p= (not /%postname%/): set fix_type="permalink", auto_fixable=true, fix_value=null.\n' +
    '- If the site tagline is empty or is "Just another WordPress site": set fix_type="tagline", auto_fixable=true, fix_value=null.\n' +
    '- If a page is missing an H1 heading (has_h1=false): set fix_type="h1_heading", auto_fixable=true, fix_value=null, and set page_id to the wp_post_id.\n' +
    '- If robots.txt is missing: set fix_type="robots_txt", auto_fixable=true, fix_value=null.\n' +
    '- All other issues (SSL, thin content): set fix_type="manual", auto_fixable=false, fix_value=null.\n' +
    '\nUse this exact JSON structure:\n' +
    '{"overallScore": <0-100>, "summary": "<2 sentence assessment>", ' +
    '"categories": [{"name": "<string>", "score": <0-100>, "description": "<string>"}], ' +
    '"issues": [{"id": "<unique string>", "page_id": <wp_post_id number or null>, "page_title": "<string>", ' +
    '"category": "<On-Page SEO|Technical SEO|Content Quality|Meta & Social|Site Structure>", ' +
    '"severity": "<critical|warning|good>", "title": "<string>", "description": "<string>", ' +
    '"fix_type": "<meta_description|seo_title|alt_text|sitemap|permalink|tagline|h1_heading|robots_txt|manual>", ' +
    '"fix_value": "<string or null>", "auto_fixable": <boolean>}], ' +
    '"quickWins": [{"action": "<string>", "impact": "<string>", "fix_type": "<string>"}]}. ' +
    'Categories must include: On-Page SEO, Technical SEO, Content Quality, Meta & Social, Site Structure. ' +
    '\nHere are the website SEO signals to analyze:\n' +
    JSON.stringify(annotatedSignals)
  );
}

/**
 * Call Gemini directly using the server's API key from .env.
 */
async function callGemini(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set in server .env');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 8192, temperature: 0.3 },
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Gemini error (${response.status}): ${err}`);
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Empty response from Gemini');

  // Strip markdown fences if present.
  const clean = text.trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
  return JSON.parse(clean);
}

/**
 * POST /api/plugin/analyze
 *
 * Body: { signals: { site: {...}, pages: [...] } }
 * Headers: X-License-Key: AISEO-...
 */
router.post('/analyze', async (req, res) => {
  // 1. Validate license key.
  const licenseKey = req.headers['x-license-key'];
  if (!validateLicenseKey(licenseKey)) {
    return res.status(401).json({ error: 'Invalid or missing license key.' });
  }

  // 2. Validate request body.
  const { signals } = req.body;
  if (!signals || typeof signals !== 'object') {
    return res.status(400).json({ error: 'Missing or malformed signals payload.' });
  }

  // 3. Build prompt and call Gemini (API key stays on server).
  try {
    const prompt = buildPluginPrompt(signals);
    const result = await callGemini(prompt);
    return res.json(result);
  } catch (err) {
    console.error('[Plugin analyze] Error:', err.message);
    return res.status(502).json({ error: 'AI analysis failed: ' + err.message });
  }
});

/**
 * POST /api/plugin/generate
 *
 * Generic text generation — used for meta descriptions, titles, alt text, etc.
 * Body: { prompt: "<instruction>" }
 * Headers: X-License-Key: AISEO-...
 */
router.post('/generate', async (req, res) => {
  const licenseKey = req.headers['x-license-key'];
  if (!validateLicenseKey(licenseKey)) {
    return res.status(401).json({ error: 'Invalid or missing license key.' });
  }

  const { prompt } = req.body;
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'Missing prompt.' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY is not set in server .env');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 256, temperature: 0.4 },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Gemini error (${response.status}): ${err}`);
    }

    const data     = await response.json();
    const text     = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error('Empty response from Gemini');

    return res.json({ text });
  } catch (err) {
    console.error('[Plugin generate] Error:', err.message);
    return res.status(502).json({ error: 'Generation failed: ' + err.message });
  }
});

// ---------------------------------------------------------------------------
// Payment — Lemon Squeezy
// ---------------------------------------------------------------------------

/**
 * Derive a deterministic license key from a Lemon Squeezy order ID.
 * Calling this twice for the same order always returns the same key,
 * so the success page is idempotent (safe to refresh).
 *
 * @param {string|number} orderId
 * @returns {string}  e.g. AISEO-AB1CD-EF2GH-IJ3KL-MN4OP-ABCD1234
 */
function licenseKeyForOrder(orderId) {
  const segments = [];
  for (let i = 0; i < 4; i++) {
    const raw = crypto
      .createHmac('sha256', LICENSE_SECRET)
      .update(`ls-order:${orderId}:seg:${i}`)
      .digest('hex');
    segments.push(raw.slice(0, 5).toUpperCase());
  }
  const body = 'AISEO-' + segments.join('-');
  const sig  = crypto
    .createHmac('sha256', LICENSE_SECRET)
    .update(body)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  return body + '-' + sig;
}

/**
 * GET /api/plugin/checkout
 *
 * Redirects the buyer to your Lemon Squeezy product checkout page.
 * Pre-fills the email field if ?email= is supplied.
 *
 * env var required: LEMONSQUEEZY_CHECKOUT_URL
 *   e.g. https://your-store.lemonsqueezy.com/checkout/buy/YOUR_VARIANT_ID
 */
router.get('/checkout', (req, res) => {
  const lsCheckout = process.env.LEMONSQUEEZY_CHECKOUT_URL;
  if (!lsCheckout || lsCheckout === 'https://your-store.lemonsqueezy.com/checkout/buy/YOUR_VARIANT_ID') {
    return res.status(503).send(
      'Payment is not configured yet. Set LEMONSQUEEZY_CHECKOUT_URL in the server .env file.',
    );
  }

  const saasUrl    = (process.env.SAAS_URL || `http://localhost:${process.env.PORT || 3001}`).replace(/\/$/, '');
  const successUrl = `${saasUrl}/api/plugin/checkout/success`;

  // Build the LS checkout URL with optional email pre-fill and a custom redirect.
  const checkoutUrl = new URL(lsCheckout);
  if (req.query.email) {
    checkoutUrl.searchParams.set('checkout[email]', req.query.email);
  }
  // LS will append ?order_id={id} to this redirect URL after payment.
  checkoutUrl.searchParams.set('checkout[redirect_url]', successUrl);

  res.redirect(303, checkoutUrl.toString());
});

/**
 * GET /api/plugin/checkout/success?order_id=...
 *
 * Called by Lemon Squeezy after a successful payment.
 * Verifies the order via the LS API, then derives + displays the license key.
 *
 * env var required: LEMONSQUEEZY_API_KEY  (from LS Dashboard → API)
 */
router.get('/checkout/success', async (req, res) => {
  const { order_id } = req.query;
  if (!order_id) {
    return res.status(400).send('Missing order_id parameter.');
  }

  const apiKey = process.env.LEMONSQUEEZY_API_KEY;
  if (!apiKey || apiKey === 'your-lemonsqueezy-api-key') {
    // Dev fallback — show the key without verification
    console.warn('[LS success] LEMONSQUEEZY_API_KEY not set — skipping order verification');
    return showLicensePage(res, order_id, '');
  }

  try {
    const response = await fetch(`https://api.lemonsqueezy.com/v1/orders/${order_id}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/vnd.api+json',
      },
    });

    if (!response.ok) {
      console.error('[LS success] LS API error:', response.status);
      return res.status(502).send('Could not verify order with Lemon Squeezy.');
    }

    const data   = await response.json();
    const status = data?.data?.attributes?.status;
    const email  = data?.data?.attributes?.user_email || '';

    if (status !== 'paid') {
      return res.status(402).send(`Order ${order_id} is not paid (status: ${status}).`);
    }

    console.log(`[LS success] Verified order ${order_id} for ${email}`);
    return showLicensePage(res, order_id, email);
  } catch (err) {
    console.error('[LS success] Error:', err.message);
    return res.status(500).send('Error verifying order: ' + err.message);
  }
});

/** Render the license key HTML page. */
function showLicensePage(res, orderId, email) {
  const licenseKey = licenseKeyForOrder(orderId);
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AI SEO Optimizer — Your License Key</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
         background:#f0f2f5;display:flex;align-items:center;justify-content:center;min-height:100vh}
    .card{background:#fff;border-radius:12px;padding:40px 48px;max-width:560px;width:94%;
          box-shadow:0 4px 24px rgba(0,0,0,.1);text-align:center}
    .check{font-size:3rem;margin-bottom:8px}
    h1{margin:0 0 8px;font-size:1.6rem;color:#111}
    .sub{color:#555;margin-bottom:28px}
    .key-box{background:#f6f8fa;border:2px dashed #e6501e;border-radius:8px;padding:18px 24px;
             margin:0 0 12px;font-family:'Courier New',monospace;font-size:1.05rem;
             letter-spacing:.06em;color:#1a1a2e;word-break:break-all;user-select:all}
    .copy-btn{background:#e6501e;color:#fff;border:none;border-radius:6px;
              padding:10px 26px;cursor:pointer;font-size:.95rem;transition:background .2s}
    .copy-btn:hover{background:#c44318}
    .steps{text-align:left;background:#f9fafb;border-radius:8px;padding:18px 20px;margin-top:28px}
    .steps h3{margin:0 0 10px;font-size:.95rem;color:#111}
    .steps ol{margin:0;padding-left:20px;color:#444;line-height:1.9;font-size:.9rem}
    .note{margin-top:20px;font-size:.82rem;color:#888}
  </style>
</head>
<body>
  <div class="card">
    <div class="check">&#x2705;</div>
    <h1>Payment Successful!</h1>
    <p class="sub">Thank you${email ? ', <strong>' + email + '</strong>' : ''}!
       Here is your activation key:</p>

    <div class="key-box" id="licKey">${licenseKey}</div>
    <button class="copy-btn" onclick="
      navigator.clipboard.writeText(document.getElementById('licKey').textContent.trim())
        .then(()=>{this.textContent='Copied!';setTimeout(()=>this.textContent='Copy License Key',2000)})
    ">Copy License Key</button>

    <div class="steps">
      <h3>How to activate:</h3>
      <ol>
        <li>Log in to your WordPress admin</li>
        <li>Go to <strong>AI SEO Optimizer &rarr; License</strong></li>
        <li>Paste the key above and click <strong>Activate License</strong></li>
      </ol>
    </div>

    <p class="note">Bookmark this page URL to retrieve your key again at any time.<br />
       Order ID: <code>${orderId}</code></p>
  </div>
</body>
</html>`);
}

/**
 * POST /api/plugin/webhook
 *
 * Lemon Squeezy webhook endpoint.
 * Register this URL in LS Dashboard → Settings → Webhooks.
 * Subscribe to the "order_created" event.
 *
 * env var: LEMONSQUEEZY_WEBHOOK_SECRET  (from LS webhook settings)
 *
 * NOTE: registered with express.raw() in index.js for signature verification.
 */
router.post('/webhook', (req, res) => {
  const webhookSecret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
  const rawBody       = req.body; // Buffer (express.raw applied in index.js)

  // Verify HMAC-SHA256 signature
  if (webhookSecret) {
    const signature = req.headers['x-signature'];
    if (!signature) {
      return res.status(400).json({ error: 'Missing X-Signature header.' });
    }
    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');
    try {
      if (!crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'))) {
        return res.status(401).json({ error: 'Invalid webhook signature.' });
      }
    } catch {
      return res.status(401).json({ error: 'Signature comparison failed.' });
    }
  } else {
    console.warn('[LS Webhook] LEMONSQUEEZY_WEBHOOK_SECRET not set — skipping signature check');
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString());
  } catch {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }

  const eventName = req.headers['x-event-name'];

  if (eventName === 'order_created') {
    const orderId = event?.data?.id;
    const email   = event?.data?.attributes?.user_email || 'unknown';
    const status  = event?.data?.attributes?.status;

    if (status === 'paid' && orderId) {
      const licenseKey = licenseKeyForOrder(orderId);
      console.log(`[LS Webhook] order_created — order: ${orderId}, email: ${email}, key: ${licenseKey}`);
      // TODO: send licenseKey via email (nodemailer / SendGrid)
    }
  }

  res.json({ received: true });
});

module.exports = router;
