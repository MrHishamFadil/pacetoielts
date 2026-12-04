#!/usr/bin/env bash
# Rewrites <lastmod> for every URL in sitemap.xml from the last git commit date of its file.
# GitHub Pages has no build step, so run this by hand before committing:  bash aeo/update-sitemap.sh
# It keeps the existing list of URLs. To add a page, add its <url> line first, then run it.
# It also warns about public .html files that are neither in the sitemap nor marked noindex.
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp)
{
echo '<?xml version="1.0" encoding="UTF-8"?>'
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
grep -o '<loc>[^<]*</loc>' sitemap.xml | sed 's#<loc>##; s#</loc>##' | while read -r u; do
  f="${u#https://pacetoielts.com/}"; [ -z "$f" ] && f=index.html
  [ -f "$f" ] || { echo "missing file for $u" >&2; exit 1; }
  d=$(git log -1 --format=%cs -- "$f")
  [ -n "$d" ] || d=$(date +%F)
  echo "<url><loc>$u</loc><lastmod>$d</lastmod></url>"
done
echo '</urlset>'
} > "$out"
mv "$out" sitemap.xml
for f in *.html; do
  grep -q "pacetoielts.com/$f<" sitemap.xml && continue
  [ "$f" = index.html ] && continue
  grep -qi 'name="robots" content="[^"]*noindex' "$f" && continue
  echo "note: $f is not in sitemap.xml and is not noindex" >&2
done
echo "sitemap.xml: $(grep -c '<loc>' sitemap.xml) URLs, $(grep -c '<lastmod>' sitemap.xml) with lastmod"
