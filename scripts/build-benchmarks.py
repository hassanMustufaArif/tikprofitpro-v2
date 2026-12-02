#!/usr/bin/env python3
"""
Build src/data/benchmarks.json: the numbers behind the free calculators' category pages and the
/reports/tiktok-shop-profit-benchmarks report. Every figure is computed from the input files below;
nothing is typed in by hand. Re-run after new exports land:

    python3 scripts/build-benchmarks.py \
        --kalodata ../profitscout/data \
        --creators ../apify/output/creators_50_2026-12-02/raw.json

INPUTS (not committed: they are raw third-party exports and stay out of the public repo)
  1. Kalodata US category exports (*_export.csv). One row per product with columns
     Date Range, Category ("L1 > L2 > L3"), Avg. Unit Price($), Commission Rate, Item Sold,
     Revenue($), Live/Video/Shopping Mall Revenue($), Creator Number, Creator Conversion Ratio,
     Product Rating. Rows are deduplicated by the TikTok product id in KalodataUrl/TikTokUrl.
  2. Apify TikTok Shop creator fetch (raw.json, items with type=creator). Each creator carries
     followers and promoVideos[] (views, likes) for the videos promoting a TikTok Shop product.

METHOD
  - Only products with at least MIN_REVENUE ($10,000) revenue in the 30-day window are kept.
  - A category gets a page only when it has at least MIN_N products. Level-2 categories are kept
    when they also make up less than 80% of their level-1 parent (otherwise they duplicate it).
  - Medians and quartiles (25th/75th percentile, linear interpolation). Commission medians use only
    rows that list a commission rate ("-" means no open affiliate commission was listed).
  - Revenue channel shares = sum of channel revenue / sum of total revenue in the category.
  - Creator like rate = likes / views per promo video; per-tier figure = median across videos.
  - No supplier (landed) cost is in these inputs, so no supplier-cost benchmark is produced.
"""
import argparse, csv, glob, json, os, re, statistics, sys
from datetime import datetime, timezone

MIN_N = 15
# Sample = top sellers: products with at least this much revenue in the 30-day window. The category
# exports are top-by-revenue lists (min ~$10.7K) except one slice of $340-$1,000 products, which would
# otherwise be mislabelled as "top-selling" and drag its category's medians down.
MIN_REVENUE = 10_000
CHILD_MAX_SHARE = 0.8
TIERS = [("Nano (under 10K)", 0, 10_000), ("Micro (10K-100K)", 10_000, 100_000),
         ("Mid-tier (100K-500K)", 100_000, 500_000), ("Macro (500K-1M)", 500_000, 1_000_000),
         ("Mega (1M+)", 1_000_000, float("inf"))]


def num(v):
    if v is None:
        return None
    s = str(v).strip().replace("$", "").replace(",", "")
    if s in ("", "-", "--"):
        return None
    pct = s.endswith("%")
    s = s.rstrip("%")
    if "-" in s[1:]:  # price ranges like "59.99-64.99": take the midpoint
        parts = [p for p in s.split("-") if p]
        try:
            vals = [float(p) for p in parts]
            return sum(vals) / len(vals)
        except ValueError:
            return None
    try:
        return float(s)
    except ValueError:
        return None


def q(vals, p):
    vals = sorted(v for v in vals if v is not None)
    if not vals:
        return None
    if len(vals) == 1:
        return vals[0]
    k = (len(vals) - 1) * p
    lo, hi = int(k), min(int(k) + 1, len(vals) - 1)
    return vals[lo] + (vals[hi] - vals[lo]) * (k - lo)


def r(v, d=2):
    return None if v is None else round(v, d)


def slugify(s):
    s = s.lower().replace("&", " ").replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def pid(row):
    for col in ("TikTokUrl", "KalodataUrl"):
        m = re.search(r"(\d{15,})", row.get(col) or "")
        if m:
            return m.group(1)
    return (row.get("Product Name") or "")[:80]


def load_kalodata(folder):
    rows, inputs, seen = [], [], set()
    for f in sorted(glob.glob(os.path.join(folder, "*_export.csv"))):
        with open(f, encoding="cp1252", errors="replace", newline="") as fh:
            data = list(csv.DictReader(fh))
        kept = 0
        below = 0
        for x in data:
            if (num(x.get("Revenue($)")) or 0) < MIN_REVENUE:
                below += 1
                continue
            key = pid(x)
            if key in seen:
                continue
            seen.add(key)
            rows.append(x)
            kept += 1
        # File names stay out of the published JSON; only counts and windows are kept.
        inputs.append({"rows": len(data), "kept_after_dedupe": kept, "below_min_revenue": below,
                       "date_ranges": sorted({x.get("Date Range", "") for x in data})})
    return rows, inputs


def summarize(rows):
    price = [num(x.get("Avg. Unit Price($)")) for x in rows]
    comm = [num(x.get("Commission Rate")) for x in rows]
    comm_listed = [c for c in comm if c is not None]
    rev = [num(x.get("Revenue($)")) for x in rows]
    units = [num(x.get("Item Sold")) for x in rows]
    creators = [num(x.get("Creator Number")) for x in rows]
    conv = [num(x.get("Creator Conversion Ratio")) for x in rows]
    rating = [num(x.get("Product Rating")) for x in rows]
    tot = sum(v or 0 for v in rev)
    ch = {k: sum(num(x.get(col)) or 0 for x in rows) for k, col in
          (("video", "Video Revenue($)"), ("live", "Live Revenue($)"), ("mall", "Shopping Mall Revenue($)"))}
    return {
        "n": len(rows),
        "price": {"median": r(q(price, .5)), "p25": r(q(price, .25)), "p75": r(q(price, .75))},
        "commission_pct": {"median": r(q(comm_listed, .5), 1), "p25": r(q(comm_listed, .25), 1),
                           "p75": r(q(comm_listed, .75), 1), "n_listed": len(comm_listed),
                           "share_listed_pct": r(100 * len(comm_listed) / len(rows), 1) if rows else None},
        "revenue_30d": {"median": r(q(rev, .5), 0), "p25": r(q(rev, .25), 0), "p75": r(q(rev, .75), 0)},
        "units_30d_median": r(q(units, .5), 0),
        "creators_median": r(q(creators, .5), 0),
        "creator_conversion_pct_median": r(q(conv, .5), 1),
        "rating_median": r(q(rating, .5), 1),
        "revenue_share_pct": {k: r(100 * v / tot, 1) if tot else None for k, v in ch.items()},
    }


def build_categories(rows):
    by1, by2 = {}, {}
    for x in rows:
        parts = [p.strip() for p in (x.get("Category") or "").split(">") if p.strip()]
        if not parts:
            continue
        by1.setdefault(parts[0], []).append(x)
        if len(parts) > 1:
            by2.setdefault((parts[0], parts[1]), []).append(x)
    cats, skipped = [], []
    for name, rs in sorted(by1.items(), key=lambda kv: -len(kv[1])):
        if len(rs) < MIN_N:
            skipped.append({"name": name, "n": len(rs), "reason": f"fewer than {MIN_N} products"})
            continue
        subs = {}
        for x in rs:
            parts = [p.strip() for p in (x.get("Category") or "").split(">") if p.strip()]
            if len(parts) > 1:
                subs[parts[1]] = subs.get(parts[1], 0) + 1
        top = max(subs.items(), key=lambda kv: kv[1]) if subs else None
        cats.append({"slug": slugify(name), "name": name, "path": name, "level": 1, "parent": None,
                     "top_subcategory": {"name": top[0], "n": top[1]} if top else None, **summarize(rs)})
    for (p, name), rs in sorted(by2.items(), key=lambda kv: -len(kv[1])):
        parent_n = len(by1[p])
        if len(rs) < MIN_N:
            skipped.append({"name": f"{p} > {name}", "n": len(rs), "reason": f"fewer than {MIN_N} products"})
            continue
        if len(rs) >= CHILD_MAX_SHARE * parent_n:
            skipped.append({"name": f"{p} > {name}", "n": len(rs),
                            "reason": f"is {round(100*len(rs)/parent_n)}% of {p}, so it would duplicate the parent page"})
            continue
        cats.append({"slug": slugify(name), "name": name, "path": f"{p} > {name}", "level": 2,
                     "parent": slugify(p), **summarize(rs)})
    slugs = [c["slug"] for c in cats]
    assert len(slugs) == len(set(slugs)), "duplicate category slug"
    return cats, skipped


def build_creators(path):
    if not path or not os.path.exists(path):
        return None
    d = json.load(open(path, encoding="utf-8"))
    items = [x for x in d.get("items", []) if isinstance(x, dict) and x.get("type") == "creator"]
    seen, creators = set(), []
    for c in items:
        k = c.get("creatorId") or c.get("username")
        if k in seen:
            continue
        seen.add(k)
        creators.append(c)
    tiers = []
    all_like = []
    for label, lo, hi in TIERS:
        cs = [c for c in creators if c.get("followers") is not None and lo <= c["followers"] < hi]
        like, nvid = [], 0
        for c in cs:
            for v in c.get("promoVideos") or []:
                views, likes = v.get("views"), v.get("likes")
                if views and views > 0 and likes is not None:
                    nvid += 1
                    like.append(100 * likes / views)
        all_like += like
        enough = len(cs) >= MIN_N
        tiers.append({"tier": label, "creators": len(cs), "videos": nvid, "enough_data": enough,
                      "like_rate_pct_median": r(q(like, .5), 2) if enough else None})
    dates = sorted(m.group(0) for c in creators for v in (c.get("promoVideos") or [])
                   for m in [re.search(r"\d{4}-\d{2}-\d{2}", str(v.get("uploadedAt") or ""))] if m)
    fetched = re.search(r"\d{4}-\d{2}-\d{2}", str((d.get("runs") or [{}])[-1].get("finishedAt") or ""))
    return {
        "source": "TikProfitPro creator database snapshot (creators promoting 50 trending TikTok Shop US products)",
        "fetched": fetched.group(0) if fetched else None,
        "creators": len(creators),
        "videos": sum(t["videos"] for t in tiers),
        "earns_commission_pct": r(100 * sum(1 for c in creators if c.get("earnsCommission")) / len(creators), 1) if creators else None,
        "like_rate_pct_median": r(q(all_like, .5), 2),
        "tiers": tiers,
        "video_dates": {"first": dates[0] if dates else None, "last": dates[-1] if dates else None},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kalodata", required=True)
    ap.add_argument("--creators")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "src", "data", "benchmarks.json"))
    a = ap.parse_args()
    rows, inputs = load_kalodata(a.kalodata)
    if not rows:
        sys.exit("no Kalodata rows found")
    cats, skipped = build_categories(rows)
    ranges = sorted({dr for i in inputs for dr in i["date_ranges"]})
    out = {
        "generated_by": "scripts/build-benchmarks.py",
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "min_sample": MIN_N,
        "min_revenue_30d": MIN_REVENUE,
        "products": {
            # Public label (owner decision pending, see changelog): third-party exports imported into
            # the TikProfitPro product database. Only category-level aggregates are published.
            "source": "TikProfitPro product database snapshot (top-selling TikTok Shop US products per category)",
            "date_ranges": ranges,
            "rows": len(rows),
            "inputs": inputs,
            "overall": summarize(rows),
            "categories": cats,
            "skipped": skipped,
        },
        "creators": build_creators(a.creators),
    }
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    print(f"wrote {a.out}: {len(rows)} products, {len(cats)} categories, "
          f"{out['creators']['creators'] if out['creators'] else 0} creators")


if __name__ == "__main__":
    main()
