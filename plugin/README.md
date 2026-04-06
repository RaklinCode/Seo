# AI SEO Optimizer — WordPress Plugin

**Version:** 1.0.0  
**Type:** Standalone WordPress plugin (one-time purchase)  
**License:** GPL v2 or later

---

## What it is

A self-contained WordPress plugin that audits and auto-fixes SEO issues using the
Anthropic Claude API. No external SaaS account required — customers supply their own
Anthropic API key.

---

## Directory structure

```
plugin/
├── docker-compose.yml          # Local dev environment (WordPress + MySQL)
├── README.md                   # This file
└── ai-seo-optimizer/           # The distributable plugin
    ├── ai-seo-optimizer.php    # Main plugin file (version lives here)
    ├── generate-keys.php       # CLI tool for generating license keys
    ├── uninstall.php
    ├── readme.txt              # WordPress.org-format readme
    ├── admin/
    │   ├── dashboard.php
    │   ├── license.php
    │   ├── settings.php
    │   └── assets/
    │       ├── script.js
    │       └── style.css
    └── includes/
        ├── class-api.php       # Anthropic API integration
        ├── class-auditor.php   # SEO audit logic
        ├── class-fixer.php     # Auto-fix logic
        ├── class-license.php   # HMAC-based offline license system
        └── class-sitemap.php   # XML sitemap generator
```

---

## Version history

| Version | Date       | Notes                  |
|---------|------------|------------------------|
| 1.0.0   | 2026-04-04 | Initial release        |

> **Versioning is independent of the SaaS product.**  
> Update the version in `ai-seo-optimizer/ai-seo-optimizer.php` (the `Version:` header
> and the `AI_SEO_VERSION` constant) and in `ai-seo-optimizer/readme.txt` (`Stable tag:`).

---

## Local development

```bash
# From the plugin/ directory
docker compose up -d
```

- WordPress: http://localhost:8080
- MySQL: localhost:3306

Upload / activate the plugin from **Plugins → Add New → Upload Plugin**, or let Docker
auto-mount it (the volume is already configured in `docker-compose.yml`).

---

## Generating license keys

```bash
php ai-seo-optimizer/generate-keys.php
```

The key secret lives in `includes/class-license.php` → `LICENSE_SECRET`. Change it
before distributing the plugin.

---

## Distribution

Zip only the `ai-seo-optimizer/` folder:

```bash
# From plugin/
zip -r ai-seo-optimizer-1.0.0.zip ai-seo-optimizer/
```
