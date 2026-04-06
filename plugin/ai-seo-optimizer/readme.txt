=== AI SEO Optimizer ===
Contributors: aiseoteam
Tags: seo, ai, claude, anthropic, sitemap, meta description, optimization
Requires at least: 5.8
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Automatically audit and fix your WordPress SEO using Claude AI from Anthropic.

== Description ==

AI SEO Optimizer uses the Anthropic Claude API to perform comprehensive SEO audits on your WordPress site and automatically fix common issues.

**Features:**

* **Full SEO Audit** — Analyzes every published page and post for SEO issues including meta descriptions, titles, headings, images, links, and more.
* **AI-Powered Analysis** — Claude AI scores your site on a 0–100 scale across five categories: On-Page SEO, Technical SEO, Content Quality, Meta & Social, and Site Structure.
* **Auto-Fix Issues** — Automatically fix meta descriptions, SEO titles, and image alt text with AI-generated, optimized content.
* **Sitemap Generator** — Generate a valid XML sitemap and ping Google and Bing to get indexed faster.
* **Audit History** — Track your SEO progress over time with a history of all past audits and scores.
* **Scheduled Audits** — Set up daily or weekly automated audits to stay on top of SEO health.
* **Complements Existing Plugins** — Works alongside Yoast SEO, Rank Math, and SEOPress. Detects active SEO plugins and syncs fixes to their meta fields.

== Installation ==

1. Upload the `ai-seo-optimizer` folder to the `/wp-content/plugins/` directory, or install the plugin through the WordPress plugins screen.
2. Activate the plugin through the 'Plugins' screen in WordPress.
3. Go to **AI SEO > Settings** in the WordPress admin.
4. Paste your Anthropic API key and click **Save Settings**.
5. Navigate to **AI SEO** and click **Run Full Audit** to get your first SEO report.

== How to Get an Anthropic API Key ==

1. Visit [console.anthropic.com](https://console.anthropic.com/) and create an account.
2. Navigate to **Settings > API Keys**.
3. Click **Create Key** and copy the generated key.
4. Paste the key into the AI SEO Optimizer settings page.

Note: API usage incurs costs based on Anthropic's pricing. Each audit typically uses a few thousand tokens.

== Frequently Asked Questions ==

= Does this plugin replace Yoast SEO or Rank Math? =

No. AI SEO Optimizer is designed to complement existing SEO plugins. It detects when Yoast SEO, Rank Math, or SEOPress is active and syncs fixes to their meta fields automatically.

= How much does the API cost? =

Each audit uses approximately 1,000–3,000 tokens depending on your site size. Individual fixes use around 500–1,000 tokens. See Anthropic's pricing page for current rates.

= Is my content sent to external servers? =

Yes. Page titles, content excerpts, and SEO signals are sent to the Anthropic API for analysis. No raw content is stored by Anthropic beyond the API request. Review Anthropic's privacy policy for details.

= Can I schedule automatic audits? =

Yes. Go to **AI SEO > Settings** and set the Auto-Audit Schedule to daily or weekly. You can also enable auto-fix options to apply fixes automatically.

= What happens when I deactivate or uninstall the plugin? =

Deactivation keeps all data intact. Uninstalling the plugin removes all plugin settings, audit history, and per-post SEO meta fields.

== Changelog ==

= 1.0.0 =
* Initial release
* Full SEO audit with Claude AI analysis
* Auto-fix for meta descriptions, SEO titles, and image alt text
* XML sitemap generator with Google and Bing ping
* Audit history tracking
* Scheduled audit support (daily/weekly)
* Compatibility with Yoast SEO, Rank Math, and SEOPress

== Upgrade Notice ==

= 1.0.0 =
Initial release of AI SEO Optimizer.
