#!/usr/bin/env python3
"""Build src/data/trending.json from TikTok Shop Sales Tracker (Apify) exports.

Usage: python3 scripts/build-trending.py <export1.json> [export2.json ...] --date YYYY-MM-DD
Inputs are the dataset items of lergassy/tiktok-shop-sales-tracker (US best sellers and/or category
pages sorted by 7-day sales). Only public listing facts are kept: name, category, price, units sold
(7 and 30 days), rating, review count and the TikTok Shop link. Run every Monday and commit.
"""
import json, re, sys

args = sys.argv[1:]
date = args[args.index("--date") + 1]
files = [a for a in args if a.endswith(".json")]
NAME_OVERRIDES_PATH = "scripts/trending-names.json"
try:
    overrides = json.load(open(NAME_OVERRIDES_PATH))
except FileNotFoundError:
    overrides = {}

rows = {}
for f in files:
    for p in json.load(open(f)):
        if p.get("type") != "product" or not p.get("productId") or not p.get("sold7d"):
            continue
        k = p["productId"]
        if k not in rows or p["sold7d"] > rows[k]["sold7d"]:
            rows[k] = p

def clean(p):
    if p["productId"] in overrides:
        return overrides[p["productId"]]
    t = re.sub(r"^\[.*?\]\s*|【.*?】", "", p["title"]).strip()
    return re.split(r"[,|]| - ", t)[0].strip()[:60]

def pace(p):
    s7, s30 = p.get("sold7d") or 0, p.get("sold30d") or 0
    if s30 <= s7 or (p.get("salesHistoryDays") or 0) < 14:
        return None
    prior_week = (s30 - s7) / 23 * 7
    return round(s7 / prior_week, 2) if prior_week > 0 else None

items, seen = [], set()
for p in sorted(rows.values(), key=lambda p: -p["sold7d"]):
    name = clean(p)
    if name.lower() in seen:
        continue
    seen.add(name.lower())
    cats = p.get("categories") or []
    items.append({
        "id": p["productId"], "name": name, "brand": p.get("brand") or None,
        "category": cats[0] if cats else "Other", "subcategory": cats[-1] if cats else "",
        "price": p.get("price"), "sold7d": p["sold7d"], "sold30d": p.get("sold30d"),
        "pace": pace(p), "rating": p.get("rating"), "reviews": p.get("reviewCount"),
        "url": p["url"],
    })

top = items[:15]
risers = sorted([i for i in items if i["pace"] and i["pace"] >= 1.5 and i["sold7d"] >= 250 and i not in top[:8]],
                key=lambda i: -i["pace"])[:8]
leaders = {}
for i in items:
    leaders.setdefault(i["category"], i)
out = {
    "week_ending": date,
    "products_checked": len(items),
    "top": top,
    "risers": risers,
    "category_leaders": sorted(leaders.values(), key=lambda i: -i["sold7d"])[:12],
}
json.dump(out, open("src/data/trending.json", "w"), indent=1)
print(f"{len(items)} products, top {len(top)}, risers {len(risers)}, leaders {len(out['category_leaders'])}")
