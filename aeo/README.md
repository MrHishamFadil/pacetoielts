# AEO / SEO tools (no packages, no keys)
- `bash aeo/check.sh [site]` weekly curl-only check: robots, sitemap lastmod, canonical, title, description, JSON-LD, noindex on account pages, status for AI/search bots, no offers/price in JSON-LD.
- `bash aeo/update-sitemap.sh` rewrites sitemap lastmod from git dates. Add new pages to sitemap.xml first.
- faq.html, tips.html and band-scores.html hold a static copy of Firestore content/<page>. If that doc changes, re-copy it into the page (and rebuild the FAQPage JSON-LD in faq.html from the visible text).
- Pace carries no pricing, payment, paid-tier or trial wording, including JSON-LD.
