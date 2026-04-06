# AI SEO Optimizer — SaaS Platform

**Version:** 1.0.0  
**Type:** SaaS subscription service ($19/month per site)

---

## What it is

A hosted web platform that manages SEO audits and fixes for multiple WordPress sites.
Customers register, add their site(s), and install the lightweight **Connector** plugin
on each WordPress site. The SaaS does all the heavy lifting (crawling, AI analysis,
fix generation); the Connector plugin applies the fixes.

---

## Products in this directory

| Folder       | What it is                                         |
|--------------|----------------------------------------------------|
| `server/`    | Node.js / Express API backend                      |
| `client/`    | React frontend dashboard                           |
| `connector/` | WordPress plugin installed on customer sites       |

> **Versioning is independent of the standalone plugin product.**  
> SaaS backend version lives in `server/package.json`.  
> Frontend version lives in `client/package.json`.  
> Connector plugin version lives in `connector/ai-seo-connector.php` (`Version:` header).

---

## Directory structure

```
saas/
├── README.md
├── server/                         # Express API
│   ├── package.json                # ← SaaS backend version
│   ├── index.js
│   ├── db.js
│   ├── middleware/
│   │   ├── auth.js                 # JWT auth
│   │   └── connector-auth.js      # Site API-key auth
│   ├── routes/
│   │   ├── auth.js
│   │   ├── sites.js
│   │   ├── audits.js
│   │   ├── connector.js
│   │   └── billing.js
│   └── services/
│       ├── crawler.js
│       ├── analyzer.js
│       └── fix-generator.js
├── client/                         # React frontend
│   ├── package.json                # ← SaaS frontend version
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── api.js
│       ├── components/
│       └── pages/
└── connector/                      # WordPress Connector plugin
    ├── ai-seo-connector.php        # ← Connector version (Version: header)
    └── readme.txt
```

---

## Version history

| Component  | Version | Date       | Notes           |
|------------|---------|------------|-----------------|
| Server     | 1.0.0   | 2026-04-04 | Initial release |
| Client     | 1.0.0   | 2026-04-04 | Initial release |
| Connector  | 1.0.0   | 2026-04-04 | Initial release |

---

## Local development

### Backend

```bash
cd saas/server
npm install
cp .env.example .env   # fill in JWT_SECRET, ANTHROPIC_API_KEY, etc.
npm run dev
```

API available at http://localhost:3001

### Frontend

```bash
cd saas/client
npm install
npm run dev
```

Dashboard available at http://localhost:5173

### Connector plugin

Install on any WordPress site by uploading the `connector/` directory to
`wp-content/plugins/`. Configure the SaaS URL and site API key under
**Settings → AI SEO Connector**.

---

## Environment variables (server/.env)

| Variable             | Description                                 |
|----------------------|---------------------------------------------|
| `PORT`               | Server port (default 3001)                  |
| `JWT_SECRET`         | Secret for signing JWTs                     |
| `ANTHROPIC_API_KEY`  | Anthropic API key for Claude AI integration |
| `CORS_ORIGIN`        | Allowed frontend origin                     |
| `STRIPE_SECRET_KEY`  | Stripe secret key (billing)                 |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret            |

---

## Distribution

- **Server**: deploy to any Node.js host (Railway, Render, VPS, etc.)
- **Client**: `npm run build` → deploy `dist/` to any static host or CDN
- **Connector**: zip `connector/` and deliver to customers via the SaaS "Add Site" flow
