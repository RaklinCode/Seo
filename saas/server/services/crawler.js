const cheerio = require('cheerio');

/**
 * Crawl a website starting from the given URL.
 * Fetches the homepage and up to 20 internal pages.
 * Extracts SEO-relevant signals from each page.
 */
async function crawl(url) {
  // Normalize the base URL
  let baseUrl;
  try {
    baseUrl = new URL(url);
  } catch {
    throw new Error(`Invalid URL: ${url}`);
  }

  const origin = baseUrl.origin;
  const ssl = baseUrl.protocol === 'https:';
  const visited = new Set();
  const toVisit = [baseUrl.href];
  const pages = [];
  const maxPages = 20;

  while (toVisit.length > 0 && pages.length < maxPages) {
    const currentUrl = toVisit.shift();

    // Normalize and deduplicate
    let normalized;
    try {
      normalized = new URL(currentUrl, origin).href.replace(/\/$/, '');
    } catch {
      continue;
    }

    if (visited.has(normalized)) continue;
    visited.add(normalized);

    // Only crawl same-origin pages
    try {
      const parsedUrl = new URL(normalized);
      if (parsedUrl.origin !== origin) continue;
    } catch {
      continue;
    }

    // Skip non-HTML resources
    if (/\.(jpg|jpeg|png|gif|svg|pdf|zip|css|js|ico|woff|woff2|ttf|eot|mp4|mp3|avi)$/i.test(normalized)) {
      continue;
    }

    try {
      const response = await fetch(normalized, {
        headers: {
          'User-Agent': 'AI-SEO-Optimizer-Bot/1.0',
          'Accept': 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html')) continue;

      const html = await response.text();
      const $ = cheerio.load(html);

      // Extract SEO signals
      const title = $('title').first().text().trim();
      const metaDescription = $('meta[name="description"]').attr('content') || '';
      const metaRobots = $('meta[name="robots"]').attr('content') || '';
      const canonical = $('link[rel="canonical"]').attr('href') || '';

      // Headings
      const h1s = [];
      $('h1').each((_, el) => {
        const text = $(el).text().trim();
        if (text) h1s.push(text);
      });

      const h2s = [];
      $('h2').each((_, el) => {
        const text = $(el).text().trim();
        if (text) h2s.push(text);
      });

      // Images
      let totalImages = 0;
      let imagesWithAlt = 0;
      let imagesWithoutAlt = 0;
      const missingAltImages = [];

      $('img').each((_, el) => {
        totalImages++;
        const alt = $(el).attr('alt');
        const src = $(el).attr('src') || '';
        if (alt && alt.trim().length > 0) {
          imagesWithAlt++;
        } else {
          imagesWithoutAlt++;
          missingAltImages.push(src);
        }
      });

      // Word count (text content excluding scripts and styles)
      $('script, style, noscript').remove();
      const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
      const wordCount = bodyText ? bodyText.split(/\s+/).length : 0;

      // Links
      const internalLinks = [];
      const externalLinks = [];

      $('a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;

        try {
          const linkUrl = new URL(href, normalized);
          if (linkUrl.origin === origin) {
            internalLinks.push(linkUrl.href);
            // Add to crawl queue
            if (!visited.has(linkUrl.href.replace(/\/$/, '')) && pages.length + toVisit.length < maxPages * 2) {
              toVisit.push(linkUrl.href);
            }
          } else {
            externalLinks.push(linkUrl.href);
          }
        } catch {
          // Skip invalid URLs
        }
      });

      pages.push({
        url: normalized,
        title,
        metaDescription,
        metaRobots,
        canonical,
        h1s,
        h2s,
        images: {
          total: totalImages,
          withAlt: imagesWithAlt,
          withoutAlt: imagesWithoutAlt,
          missingAltSrcs: missingAltImages.slice(0, 10),
        },
        wordCount,
        internalLinks: internalLinks.length,
        externalLinks: externalLinks.length,
        statusCode: response.status,
      });
    } catch (err) {
      // Skip pages that fail to load — log but don't crash
      console.warn(`Crawl warning: failed to fetch ${normalized}: ${err.message}`);
    }
  }

  // Build site-level summary
  const siteTitle = pages.length > 0 ? pages[0].title : '';

  return {
    site: {
      url: origin,
      title: siteTitle,
      ssl,
      pageCount: pages.length,
    },
    pages,
  };
}

module.exports = { crawl };
