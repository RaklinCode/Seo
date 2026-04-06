/**
 * Analyze crawled SEO signals using Google Gemini.
 * Returns structured analysis with scores, issues, and quick wins.
 */
async function analyze(signals) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is required. Set it in .env');
  }

  const prompt = buildPrompt(signals);

  // Retry up to 3 times on 429 rate-limit responses, honouring the retryDelay.
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 8192,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (response.status === 429) {
      // Parse the suggested retryDelay from the error body (default 60s).
      let waitMs = 60000;
      try {
        const errBody = await response.json();
        const retryInfo = errBody?.error?.details?.find(d => d['@type']?.includes('RetryInfo'));
        if (retryInfo?.retryDelay) {
          const secs = parseInt(retryInfo.retryDelay.replace('s', ''), 10);
          if (!isNaN(secs)) waitMs = secs * 1000 + 1000;
        }
        lastErr = new Error(`Gemini API error (429): ${JSON.stringify(errBody, null, 2)}`);
      } catch {
        lastErr = new Error('Gemini API rate limit hit (429)');
      }
      if (attempt < 3) {
        console.warn(`Gemini 429 — waiting ${waitMs / 1000}s before retry ${attempt + 1}/3...`);
        await new Promise(r => setTimeout(r, waitMs));
        continue;
      }
      throw lastErr;
    }

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Gemini API error (${response.status}): ${err}`);
    }

    const data = await response.json();

    // Extract text from Gemini response.
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Empty response from Gemini API');
    }

    // Parse JSON from the response.
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Failed to parse AI analysis response');
    }

    const analysis = JSON.parse(jsonMatch[0]);

    return {
      overallScore: Math.min(100, Math.max(0, analysis.overallScore || 0)),
      summary: analysis.summary || 'Analysis complete.',
      categories: Array.isArray(analysis.categories) ? analysis.categories : [],
      issues: Array.isArray(analysis.issues) ? analysis.issues : [],
      quickWins: Array.isArray(analysis.quickWins) ? analysis.quickWins : [],
      codeSuggestions: Array.isArray(analysis.codeSuggestions) ? analysis.codeSuggestions : [],
    };
  }

  throw lastErr || new Error('Gemini API failed after retries');
}

function buildPrompt(signals) {
  const { site, pages } = signals;

  const pagesSummary = pages.map((page, index) => ({
    page_id: index,
    url: page.url,
    title: page.title || '(missing)',
    metaDescription: page.metaDescription || '(missing)',
    h1s: page.h1s,
    h2s: page.h2s.slice(0, 5),
    images: page.images,
    wordCount: page.wordCount,
    internalLinks: page.internalLinks,
    externalLinks: page.externalLinks,
    statusCode: page.statusCode,
    canonical: page.canonical,
  }));

  return `You are an expert SEO analyst. Analyze the following website crawl data and provide a comprehensive SEO audit with ready-to-use code snippets the user can copy-paste into their site.

WEBSITE: ${site.url}
SSL: ${site.ssl ? 'Yes' : 'No'}
PAGES CRAWLED: ${site.pageCount}

PAGE DATA:
${JSON.stringify(pagesSummary, null, 2)}

Respond with a single JSON object with this exact structure:
{
  "overallScore": <number 0-100>,
  "summary": "<brief 2-3 sentence summary of the site's SEO health>",
  "categories": [
    {
      "name": "<category name, e.g. 'Technical SEO', 'Content Quality', 'Meta Tags', 'Images', 'Link Structure'>",
      "score": <number 0-100>,
      "description": "<brief description of findings in this category>"
    }
  ],
  "issues": [
    {
      "id": "<unique issue id like 'missing-meta-desc-0'>",
      "title": "<short issue title>",
      "description": "<detailed description of the issue and why it matters>",
      "severity": "<critical|high|medium|low>",
      "category": "<matching category name>",
      "page_url": "<URL of the affected page>",
      "page_id": <index of the page in the pages array>,
      "auto_fixable": <true if a direct CMS API fix can be applied, false otherwise>,
      "fix_type": "<one of: seo_title | meta_description | content | slug | featured_image_alt — only when auto_fixable is true, else null>",
      "fix_value": "<the exact new value to write via the CMS API — only when auto_fixable is true, else null>"
    }
  ],
  "quickWins": [
    "<actionable quick win recommendation as a string>"
  ],
  "codeSuggestions": [
    {
      "id": "<unique id like 'fix-meta-desc-0'>",
      "title": "<short descriptive title, e.g. 'Add meta description for homepage'>",
      "description": "<1-2 sentence explanation of what this code does and why>",
      "category": "<meta_tags|structured_data|images|technical|content|performance>",
      "language": "<html|json|text|css|javascript|htaccess>",
      "code": "<the exact code snippet to copy-paste, properly formatted>",
      "page_url": "<URL of the page this applies to>",
      "priority": "<critical|high|medium|low>",
      "where_to_add": "<brief instruction like 'Add inside <head> tag' or 'Add to robots.txt'>"
    }
  ]
}

Important guidelines:
- Be thorough but practical. Focus on issues that have real SEO impact.
- For issues: set auto_fixable=true and populate fix_type + fix_value whenever a simple CMS API write can resolve the issue (e.g. missing/bad meta description → fix_type="meta_description", fix_value="<your improved description>"; missing/bad title → fix_type="seo_title", fix_value="<improved title>"; bad slug → fix_type="slug", fix_value="<slug>"; missing image alt → fix_type="featured_image_alt", fix_value="<alt text>"). Otherwise set auto_fixable=false and fix_type/fix_value to null.
- For codeSuggestions, generate READY-TO-USE code that the user can directly copy-paste. This is for ANY website, not just WordPress.
- Code suggestions should include:
  * Missing or improved <title> tags
  * Missing or improved meta descriptions
  * Missing Open Graph and Twitter Card meta tags
  * Missing or improved image alt attributes (use <img> tag examples)
  * JSON-LD structured data (Organization, WebSite, BreadcrumbList, Article, etc.)
  * Canonical URL tags if missing
  * robots.txt improvements
  * Heading hierarchy fixes (show corrected HTML)
  * Missing viewport meta tag
  * Missing charset meta tag
  * Hreflang tags if applicable
  * Performance hints (preconnect, dns-prefetch link tags)
- Each code snippet must be complete and ready to paste — do NOT use placeholders like "your-description-here". Use actual content derived from the page data.
- Include 5-15 code suggestions, prioritizing the most impactful ones.
- Include at least 3-5 quick wins.
- Score should reflect real SEO health: 90+ is excellent, 70-89 is good, 50-69 needs work, below 50 is poor.
- Categories should cover: Technical SEO, Content Quality, Meta Tags, Images, Link Structure at minimum.`;
}

module.exports = { analyze };
