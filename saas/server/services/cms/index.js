/**
 * CMS Integration Factory.
 *
 * Returns the appropriate CMS adapter based on platform name.
 * Each adapter exposes: testConnection, fetchContent, applyFix.
 */

const wordpress = require('./wordpress');
const shopify   = require('./shopify');
const webflow   = require('./webflow');

const adapters = {
  wordpress,
  shopify,
  webflow,
};

/**
 * Supported CMS platforms with display info.
 */
const PLATFORMS = [
  {
    id: 'wordpress',
    name: 'WordPress',
    icon: 'W',
    description: 'Connect via WordPress REST API using Application Passwords.',
    fields: [
      { key: 'username', label: 'WordPress Username', type: 'text', required: true, placeholder: 'admin' },
      { key: 'appPassword', label: 'Application Password', type: 'password', required: true, placeholder: 'xxxx xxxx xxxx xxxx xxxx xxxx', help: 'Generate one at Users → Profile → Application Passwords in WP Admin.' },
    ],
  },
  {
    id: 'shopify',
    name: 'Shopify',
    icon: 'S',
    description: 'Connect via Shopify Admin API using a custom app access token.',
    fields: [
      { key: 'storeDomain', label: 'Store Domain', type: 'text', required: true, placeholder: 'mystore.myshopify.com' },
      { key: 'accessToken', label: 'Admin API Access Token', type: 'password', required: true, placeholder: 'shpat_...', help: 'Create a custom app in Shopify Admin → Settings → Apps and sales channels → Develop apps.' },
    ],
  },
  {
    id: 'webflow',
    name: 'Webflow',
    icon: 'Wf',
    description: 'Connect via Webflow v2 API using your site token.',
    fields: [
      { key: 'siteId', label: 'Site ID', type: 'text', required: true, placeholder: '64a...',  help: 'Find in Webflow Site Settings → General → Site ID.' },
      { key: 'apiToken', label: 'API Token', type: 'password', required: true, placeholder: 'Bearer token from Webflow dashboard', help: 'Generate at Webflow → Workspace Settings → Integrations → API Access.' },
    ],
  },
];

/**
 * Get adapter for a given platform.
 */
function getAdapter(platform) {
  const adapter = adapters[platform];
  if (!adapter) {
    throw new Error(`Unsupported CMS platform: ${platform}. Supported: ${Object.keys(adapters).join(', ')}`);
  }
  return adapter;
}

/**
 * List available platforms with their configuration fields.
 */
function listPlatforms() {
  return PLATFORMS;
}

module.exports = {
  getAdapter,
  listPlatforms,
  PLATFORMS,
};
