/**
 * Shopify CMS Integration via Admin REST API.
 *
 * Supports:
 *  - Fetching products, pages, blog articles with SEO metadata
 *  - Updating SEO titles and meta descriptions
 *  - Updating product descriptions and page content
 */

const TIMEOUT_MS = 15000;

/**
 * Generic Shopify Admin API request.
 * credentials: { storeDomain: 'mystore.myshopify.com', accessToken: '...' }
 */
async function shopifyFetch(credentials, endpoint, options = {}) {
  const domain = credentials.storeDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const url = `https://${domain}/admin/api/2024-01${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': credentials.accessToken,
      'User-Agent': 'AI-SEO-Optimizer/1.0',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Shopify API error (${response.status}): ${text}`);
  }

  return response.json();
}

/**
 * Test the connection to a Shopify store.
 */
async function testConnection(siteUrl, credentials) {
  try {
    const data = await shopifyFetch(credentials, '/shop.json');
    return {
      success: true,
      info: {
        siteName: data.shop?.name || '',
        siteDescription: data.shop?.description || '',
        url: `https://${data.shop?.domain || credentials.storeDomain}`,
        plan: data.shop?.plan_name || '',
        currency: data.shop?.currency || '',
      },
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Fetch all products, pages, and blog articles with SEO data.
 */
async function fetchContent(siteUrl, credentials) {
  const items = [];

  // Fetch products
  try {
    const data = await shopifyFetch(credentials, '/products.json?limit=250&fields=id,title,handle,body_html,metafields_global_title_tag,metafields_global_description_tag,images,updated_at');
    for (const product of (data.products || [])) {
      items.push({
        type: 'product',
        id: String(product.id),
        title: product.title || '',
        slug: product.handle || '',
        url: `https://${credentials.storeDomain}/products/${product.handle}`,
        content: product.body_html || '',
        seo_title: product.metafields_global_title_tag || product.title || '',
        meta_description: product.metafields_global_description_tag || '',
        modified: product.updated_at,
        images: (product.images || []).map(img => ({
          id: String(img.id),
          src: img.src,
          alt: img.alt || '',
        })),
      });
    }
  } catch (err) {
    console.warn('Shopify: Failed to fetch products:', err.message);
  }

  // Fetch pages
  try {
    const data = await shopifyFetch(credentials, '/pages.json?limit=250');
    for (const page of (data.pages || [])) {
      items.push({
        type: 'page',
        id: String(page.id),
        title: page.title || '',
        slug: page.handle || '',
        url: `https://${credentials.storeDomain}/pages/${page.handle}`,
        content: page.body_html || '',
        seo_title: page.metafields_global_title_tag || page.title || '',
        meta_description: page.metafields_global_description_tag || '',
        modified: page.updated_at,
      });
    }
  } catch (err) {
    console.warn('Shopify: Failed to fetch pages:', err.message);
  }

  // Fetch blog articles
  try {
    const blogsData = await shopifyFetch(credentials, '/blogs.json?limit=50');
    for (const blog of (blogsData.blogs || [])) {
      try {
        const articlesData = await shopifyFetch(credentials, `/blogs/${blog.id}/articles.json?limit=250`);
        for (const article of (articlesData.articles || [])) {
          items.push({
            type: 'article',
            id: String(article.id),
            title: article.title || '',
            slug: article.handle || '',
            url: `https://${credentials.storeDomain}/blogs/${blog.handle}/${article.handle}`,
            content: article.body_html || '',
            excerpt: article.summary_html?.replace(/<[^>]*>/g, '').trim() || '',
            seo_title: article.metafields_global_title_tag || article.title || '',
            meta_description: article.metafields_global_description_tag || '',
            modified: article.updated_at,
            blog_id: String(blog.id),
            blog_title: blog.title,
          });
        }
      } catch (err) {
        console.warn(`Shopify: Failed to fetch articles for blog ${blog.id}:`, err.message);
      }
    }
  } catch (err) {
    console.warn('Shopify: Failed to fetch blogs:', err.message);
  }

  return items;
}

/**
 * Apply a fix to a Shopify resource.
 */
async function applyFix(siteUrl, credentials, fix) {
  const { fix_type, target_id, new_value, target_type } = fix;

  if (!target_id) throw new Error('target_id is required to apply a Shopify fix');

  switch (target_type) {
    case 'product': {
      const body = {};
      if (fix_type === 'seo_title') body.metafields_global_title_tag = new_value;
      else if (fix_type === 'meta_description') body.metafields_global_description_tag = new_value;
      else if (fix_type === 'content') body.body_html = new_value;
      else if (fix_type === 'title') body.title = new_value;
      else return { success: false, message: `Unsupported fix type for products: ${fix_type}` };

      await shopifyFetch(credentials, `/products/${target_id}.json`, {
        method: 'PUT',
        body: JSON.stringify({ product: { id: parseInt(target_id), ...body } }),
      });
      return { success: true, message: `Updated ${fix_type} for product #${target_id}` };
    }

    case 'page': {
      const body = {};
      if (fix_type === 'seo_title') body.metafields_global_title_tag = new_value;
      else if (fix_type === 'meta_description') body.metafields_global_description_tag = new_value;
      else if (fix_type === 'content') body.body_html = new_value;
      else if (fix_type === 'title') body.title = new_value;
      else return { success: false, message: `Unsupported fix type for pages: ${fix_type}` };

      await shopifyFetch(credentials, `/pages/${target_id}.json`, {
        method: 'PUT',
        body: JSON.stringify({ page: { id: parseInt(target_id), ...body } }),
      });
      return { success: true, message: `Updated ${fix_type} for page #${target_id}` };
    }

    case 'article': {
      const blogId = fix.blog_id;
      if (!blogId) return { success: false, message: 'blog_id required for article fixes' };

      const body = {};
      if (fix_type === 'seo_title') body.metafields_global_title_tag = new_value;
      else if (fix_type === 'meta_description') body.metafields_global_description_tag = new_value;
      else if (fix_type === 'content') body.body_html = new_value;
      else if (fix_type === 'title') body.title = new_value;
      else return { success: false, message: `Unsupported fix type for articles: ${fix_type}` };

      await shopifyFetch(credentials, `/blogs/${blogId}/articles/${target_id}.json`, {
        method: 'PUT',
        body: JSON.stringify({ article: { id: parseInt(target_id), ...body } }),
      });
      return { success: true, message: `Updated ${fix_type} for article #${target_id}` };
    }

    default:
      return { success: false, message: `Unsupported target type: ${target_type}` };
  }
}

module.exports = {
  platform: 'shopify',
  testConnection,
  fetchContent,
  applyFix,
};
