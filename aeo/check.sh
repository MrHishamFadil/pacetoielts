#!/usr/bin/env bash
# Weekly AEO/SEO check for pacetoielts.com. curl + standard shell tools only.
# No packages, accounts or API keys. Usage: bash aeo/check.sh [https://pacetoielts.com]
# Exit code 1 if any FAIL line is printed.
SITE="${1:-https://pacetoielts.com}"
UA="Mozilla/5.0 (compatible; pace-aeo-check)"
fails=0; warns=0
ok(){ echo "PASS  $*"; }
warn(){ echo "WARN  $*"; warns=$((warns+1)); }
fail(){ echo "FAIL  $*"; fails=$((fails+1)); }
code(){ curl -s -o /dev/null -m 25 -w '%{http_code}' -A "${2:-$UA}" "$1"; }
body(){ curl -s -m 25 -L -A "$UA" "$1"; }

echo "== $SITE  $(date '+%Y-%m-%d %H:%M %Z')"

echo "-- host"
c=$(code "$SITE/"); [ "$c" = 200 ] && ok "home 200" || fail "home returned $c"
host="${SITE#https://}"
w=$(curl -s -o /dev/null -m 25 -w '%{http_code} %{redirect_url}' "https://www.$host/")
case "$w" in 301*"$SITE"*|308*"$SITE"*) ok "www redirects to apex ($w)";; *) warn "www does not redirect to apex: $w";; esac

echo "-- robots.txt"
r=$(body "$SITE/robots.txt")
[ -n "$r" ] && ok "robots.txt readable" || fail "robots.txt empty"
echo "$r" | grep -qi "^Sitemap: $SITE/sitemap.xml" && ok "robots lists the sitemap" || fail "robots has no Sitemap line"
echo "$r" | grep -qi '^Disallow: /$' && fail "robots blocks the whole site"
echo "$r" | grep -i '^Disallow' | sed 's/^/      /'

echo "-- sitemap.xml"
s=$(body "$SITE/sitemap.xml")
n=$(echo "$s" | grep -c '<loc>'); l=$(echo "$s" | grep -c '<lastmod>')
[ "$n" -gt 0 ] && ok "sitemap has $n URLs" || fail "sitemap has no URLs"
[ "$n" = "$l" ] && ok "all $n URLs have lastmod" || warn "only $l of $n URLs have lastmod"
echo "$s" | grep -o '<lastmod>[^<]*' | sed 's/<lastmod>//' | sort | tail -1 | sed 's/^/      newest lastmod: /'
c=$(code "$SITE/llms.txt"); [ "$c" = 200 ] && ok "llms.txt 200" || warn "llms.txt returned $c"

echo "-- pages (title, description, canonical, JSON-LD, noindex)"
urls=$(echo "$s" | grep -o '<loc>[^<]*' | sed 's/<loc>//')
titles=$(mktemp); trap 'rm -f "$titles"' EXIT
for u in $urls; do
  h=$(body "$u")
  [ -z "$h" ] && { fail "$u: no body"; continue; }
  t=$(echo "$h" | tr '\n' ' ' | grep -o '<title>[^<]*' | head -1 | sed 's/<title>//')
  d=$(echo "$h" | tr '\n' ' ' | grep -o 'name="description" content="[^"]*' | head -1)
  cn=$(echo "$h" | tr '\n' ' ' | grep -o '<link rel="canonical" href="[^"]*' | head -1 | sed 's/.*href="//')
  [ -n "$t" ] || fail "$u: no <title>"
  [ -n "$d" ] || fail "$u: no meta description"
  [ "$cn" = "$u" ] || warn "$u: canonical is '$cn'"
  echo "$h" | grep -q 'application/ld+json' || warn "$u: no JSON-LD"
  echo "$h" | grep -qi 'name="robots" content="[^"]*noindex' && fail "$u: is in the sitemap but has noindex"
  echo "$t" >> "$titles"
done
dup=$(sort "$titles" | uniq -d | head -5)
[ -z "$dup" ] && ok "all page titles are unique" || { warn "duplicate titles:"; echo "$dup" | sed 's/^/      /'; }
long=$(awk 'length($0)>70' "$titles" | wc -l); [ "$long" = 0 ] && ok "no title over 70 characters" || warn "$long titles over 70 characters"

echo "-- account pages stay out of search"
for p in dashboard my-plan homework mistakes; do
  h=$(body "$SITE/$p.html")
  echo "$h" | grep -qi 'name="robots" content="[^"]*noindex' && ok "$p.html has noindex" || fail "$p.html lacks noindex"
done

echo "-- AI and search crawlers (status for the home page)"
for bot in GPTBot OAI-SearchBot ClaudeBot PerplexityBot Google-Extended Googlebot bingbot; do
  c=$(code "$SITE/" "Mozilla/5.0 (compatible; $bot/1.0)")
  [ "$c" = 200 ] && ok "$bot $c" || fail "$bot got $c"
done

echo "-- no pricing language in public JSON-LD"
for u in "$SITE/" $urls; do
  body "$u" | tr '\n' ' ' | sed 's#</script>#</script>\n#g' | grep 'application/ld+json' | grep -Eqi '"(offers|price|priceCurrency|aggregateRating|review)"' && fail "$u: JSON-LD has offers/price/rating/review"
done
echo "      (checked)"

echo "== done: $fails FAIL, $warns WARN"
[ "$fails" = 0 ]
