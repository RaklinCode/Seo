/**
 * WordPress CMS Integration via REST API.
 *
 * Supports:
 *  - Fetching pages/posts with SEO metadata
 *  - Updating titles, content, excerpts
 *  - Updating SEO meta via Yoast SEO / RankMath / generic post_meta
 *  - Updating featured images and alt text
 */

const TIMEOUT_MS = 15000;

/**
 * Build Authorization header from credentials.
 * Supports Application Passwords (user:pass base64) or JWT tokens.
 */
function authHeader(credentials) {
  if (credentials.token) {
    return `Bearer ${credentials.token}`;
  }
  if (credentials.username && credentials.appPassword) {
    const encoded = Buffer.from(`${credentials.username}:${credentials.appPassword}`).toString('base64');
    return `Basic ${encoded}`;
  }
  throw new Error('WordPress credentials missing: need token or username + appPassword');
}

/**
 * Generic WP REST API request.
 */
async function wpFetch(siteUrl, endpoint, credentials, options = {}) {
  const base = siteUrl.replace(/\/+$/, '');
  const url = `${base}/wp-json/wp/v2${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': authHeader(credentials),
      'User-Agent': 'AI-SEO-Optimizer/1.0',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`WordPress API error (${response.status}): ${text}`);
  }

  return response.json();
}

/**
 * Test the connection to a WordPress site.
 */
async function testConnection(siteUrl, credentials) {
  try {
    // Try fetching the site info — doesn't require auth but validates URL
    const base = siteUrl.replace(/\/+$/, '');
    const infoRes = await fetch(`${base}/wp-json/`, {
      headers: { 'User-Agent': 'AI-SEO-Optimizer/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!infoRes.ok) {
      return { success: false, error: 'Cannot reach WordPress REST API. Is the site URL correct?' };
    }

    const info = await infoRes.json();

    // Now test auth by fetching current user
    const user = await wpFetch(siteUrl, '/users/me?context=edit', credentials);

    return {
      success: true,
      info: {
        siteName: info.name || '',
        siteDescription: info.description || '',
        url: info.url || siteUrl,
        wpVersion: info.namespaces?.includes('wp/v2') ? 'v2' : 'unknown',
        userName: user.name || user.slug || '',
        userRole: user.roles?.[0] || 'unknown',
      },
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Fetch all pages and posts with SEO-relevant data.
 */
async function fetchContent(siteUrl, credentials) {
  const items = [];

  // Fetch pages
  try {
    const pages = await wpFetch(siteUrl, '/pages?per_page=100&status=publish', credentials);
    for (const page of pages) {
      items.push({
        type: 'page',
        id: String(page.id),
        title: page.title?.rendered || '',
        slug: page.slug,
        url: page.link,
        excerpt: page.excerpt?.rendered?.replace(/<[^>]*>/g, '').trim() || '',
        content: page.content?.rendered || '',
        modified: page.modified,
        // Yoast SEO fields (if plugin is active)
        seo_title: page.yoast_head_json?.title || page.rank_math_title || '',
        meta_description: page.yoast_head_json?.description || page.rank_math_description || page.excerpt?.rendered?.replace(/<[^>]*>/g, '').trim() || '',
        og_title: page.yoast_head_json?.og_title || '',
        og_description: page.yoast_head_json?.og_description || '',
        canonical: page.yoast_head_json?.canonical || page.link,
        featured_media: page.featured_media || null,
      });
    }
  } catch (err) {
    console.warn('WP: Failed to fetch pages:', err.message);
  }

  // Fetch posts
  try {
    const posts = await wpFetch(siteUrl, '/posts?per_page=100&status=publish', credentials);
    for (const post of posts) {
      items.push({
        type: 'post',
        id: String(post.id),
        title: post.title?.rendered || '',
        slug: post.slug,
        url: post.link,
        excerpt: post.excerpt?.rendered?.replace(/<[^>]*>/g, '').trim() || '',
        content: post.content?.rendered || '',
        modified: post.modified,
        seo_title: post.yoast_head_json?.title || post.rank_math_title || '',
        meta_description: post.yoast_head_json?.description || post.rank_math_description || post.excerpt?.rendered?.replace(/<[^>]*>/g, '').trim() || '',
        og_title: post.yoast_head_json?.og_title || '',
        og_description: post.yoast_head_json?.og_description || '',
        canonical: post.yoast_head_json?.canonical || post.link,
        featured_media: post.featured_media || null,
        categories: post.categories || [],
        tags: post.tags || [],
      });
    }
  } catch (err) {
    console.warn('WP: Failed to fetch posts:', err.message);
  }

  return items;
}

/**
 * Apply a fix to a WordPress page or post.
 *
 * Supported fix_types:
 *  - seo_title      → update post title
 *  - meta_description → update excerpt (and Yoast if available)
 *  - content         → update post content
 *  - slug            → update slug/permalink
 *  - featured_image_alt → update alt text on featured image
 */
async function applyFix(siteUrl, credentials, fix) {
  const { fix_type, target_id, new_value } = fix;

  if (!target_id) throw new Error('target_id is required to apply a WordPress fix');

  const isPage = fix.target_type === 'page';
  const endpoint = isPage ? `/pages/${target_id}` : `/posts/${target_id}`;

  switch (fix_type) {
    case 'seo_title': {
      await wpFetch(siteUrl, endpoint, credentials, {
        method: 'POST',
        body: JSON.stringify({ title: new_value }),
      });
      return { success: true, message: `Updated title for ${isPage ? 'page' : 'post'} #${target_id}` };
    }

    case 'meta_description': {
      // Update excerpt as meta description fallback
      const body = { excerpt: new_value };
      // Try Yoast meta too
      try {
        body.meta = { _yoast_wpseo_metadesc: new_value };
      } catch { /* ignore if meta not supported */ }
      await wpFetch(siteUrl, endpoint, credentials, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return { success: true, message: `Updated meta description for ${isPage ? 'page' : 'post'} #${target_id}` };
    }

    case 'content': {
      await wpFetch(siteUrl, endpoint, credentials, {
        method: 'POST',
        body: JSON.stringify({ content: new_value }),
      });
      return { success: true, message: `Updated content for ${isPage ? 'page' : 'post'} #${target_id}` };
    }

    case 'slug': {
      await wpFetch(siteUrl, endpoint, credentials, {
        method: 'POST',
        body: JSON.stringify({ slug: new_value }),
      });
      return { success: true, message: `Updated slug for ${isPage ? 'page' : 'post'} #${target_id}` };
    }

    case 'featured_image_alt': {
      // First get the featured media ID
      const item = await wpFetch(siteUrl, endpoint, credentials);
      if (!item.featured_media) {
        return { success: false, message: 'No featured image found' };
      }
      await wpFetch(siteUrl, `/media/${item.featured_media}`, credentials, {
        method: 'POST',
        body: JSON.stringify({ alt_text: new_value }),
      });
      return { success: true, message: `Updated alt text for featured image of ${isPage ? 'page' : 'post'} #${target_id}` };
    }

    default:
      return { success: false, message: `Unsupported fix type: ${fix_type}` };
  }
}

module.exports = {
  platform: 'wordpress',
  testConnection,
  fetchContent,
  applyFix,
};
