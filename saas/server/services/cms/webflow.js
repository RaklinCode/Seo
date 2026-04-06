/**
 * Webflow CMS Integration via v2 API.
 *
 * Supports:
 *  - Fetching pages and CMS collection items with SEO data
 *  - Updating page SEO settings (title, description, OG tags)
 *  - Updating collection item fields
 */

const TIMEOUT_MS = 15000;
const BASE_URL = 'https://api.webflow.com/v2';

/**
 * Generic Webflow API request.
 * credentials: { apiToken: '...', siteId: '...' }
 */
async function webflowFetch(endpoint, credentials, options = {}) {
  const url = `${BASE_URL}${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${credentials.apiToken}`,
      'User-Agent': 'AI-SEO-Optimizer/1.0',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Webflow API error (${response.status}): ${text}`);
  }

  return response.json();
}

/**
 * Test the connection to a Webflow site.
 */
async function testConnection(siteUrl, credentials) {
  try {
    // Verify token by fetching authorized user
    const authInfo = await webflowFetch('/token/authorized_by', credentials);

    // Fetch site info
    const site = await webflowFetch(`/sites/${credentials.siteId}`, credentials);

    return {
      success: true,
      info: {
        siteName: site.displayName || site.shortName || '',
        siteDescription: '',
        url: site.customDomains?.[0]?.url || `https://${site.shortName}.webflow.io`,
        lastPublished: site.lastPublished || '',
        authorizedBy: authInfo.firstName
          ? `${authInfo.firstName} ${authInfo.lastName || ''}`
          : authInfo.email || '',
      },
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Fetch all pages and CMS collection items.
 */
async function fetchContent(siteUrl, credentials) {
  const items = [];
  const siteId = credentials.siteId;

  // Fetch static pages
  try {
    const pagesData = await webflowFetch(`/sites/${siteId}/pages`, credentials);
    for (const page of (pagesData.pages || [])) {
      items.push({
        type: 'page',
        id: page.id,
        title: page.title || page.slug || '',
        slug: page.slug || '',
        url: page.url || `/${page.slug}`,
        seo_title: page.seo?.title || page.title || '',
        meta_description: page.seo?.description || '',
        og_title: page.openGraph?.title || '',
        og_description: page.openGraph?.description || '',
        og_image: page.openGraph?.titleCopied ? '' : (page.openGraph?.image?.url || ''),
        modified: page.lastUpdated || page.createdOn,
      });
    }
  } catch (err) {
    console.warn('Webflow: Failed to fetch pages:', err.message);
  }

  // Fetch CMS collections and their items
  try {
    const collectionsData = await webflowFetch(`/sites/${siteId}/collections`, credentials);
    for (const collection of (collectionsData.collections || [])) {
      try {
        const itemsData = await webflowFetch(`/collections/${collection.id}/items`, credentials);
        for (const item of (itemsData.items || [])) {
          items.push({
            type: 'collection_item',
            id: item.id,
            collection_id: collection.id,
            collection_name: collection.displayName || collection.slug,
            title: item.fieldData?.name || item.fieldData?.title || '',
            slug: item.fieldData?.slug || '',
            url: `/${collection.slug}/${item.fieldData?.slug || ''}`,
            content: item.fieldData?.['post-body'] || item.fieldData?.body || item.fieldData?.content || '',
            seo_title: item.fieldData?.['seo-title'] || item.fieldData?.name || '',
            meta_description: item.fieldData?.['seo-description'] || item.fieldData?.['meta-description'] || '',
            modified: item.lastUpdated || item.createdOn,
          });
        }
      } catch (err) {
        console.warn(`Webflow: Failed to fetch items for collection ${collection.id}:`, err.message);
      }
    }
  } catch (err) {
    console.warn('Webflow: Failed to fetch collections:', err.message);
  }

  return items;
}

/**
 * Apply a fix to a Webflow page or collection item.
 */
async function applyFix(siteUrl, credentials, fix) {
  const { fix_type, target_id, new_value, target_type } = fix;

  if (!target_id) throw new Error('target_id is required to apply a Webflow fix');

  if (target_type === 'page' || !target_type) {
    // Update page SEO settings
    const body = {};
    if (fix_type === 'seo_title') body.seo = { title: new_value };
    else if (fix_type === 'meta_description') body.seo = { description: new_value };
    else if (fix_type === 'og_title') body.openGraph = { title: new_value };
    else if (fix_type === 'og_description') body.openGraph = { description: new_value };
    else return { success: false, message: `Unsupported fix type for pages: ${fix_type}` };

    const siteId = credentials.siteId;
    await webflowFetch(`/sites/${siteId}/pages/${target_id}`, credentials, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return { success: true, message: `Updated ${fix_type} for page ${target_id}` };
  }

  if (target_type === 'collection_item') {
    const collectionId = fix.collection_id;
    if (!collectionId) return { success: false, message: 'collection_id required for collection item fixes' };

    const fieldData = {};
    if (fix_type === 'seo_title') fieldData['seo-title'] = new_value;
    else if (fix_type === 'meta_description') fieldData['seo-description'] = new_value;
    else if (fix_type === 'content') fieldData['post-body'] = new_value;
    else if (fix_type === 'title') fieldData.name = new_value;
    else return { success: false, message: `Unsupported fix type for collection items: ${fix_type}` };

    await webflowFetch(`/collections/${collectionId}/items/${target_id}`, credentials, {
      method: 'PATCH',
      body: JSON.stringify({ fieldData }),
    });
    return { success: true, message: `Updated ${fix_type} for collection item ${target_id}` };
  }

  return { success: false, message: `Unsupported target type: ${target_type}` };
}

module.exports = {
  platform: 'webflow',
  testConnection,
  fetchContent,
  applyFix,
};
