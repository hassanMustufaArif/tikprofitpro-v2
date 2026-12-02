import { useMemo, useState } from "react";
import ToolLayout from "@/components/tools/ToolLayout";
import ToolHead from "@/components/tools/ToolHead";
import { Bluf, DataTable, FaqBlock, HubLinks, NumberField, ProductsCta, Section, SourceList, Stat } from "@/components/tools/parts";
import { affiliateEarnings, fmtInt, fmtMoney } from "@/lib/calculators";
import { CATEGORIES, DATA_WINDOW, OVERALL, categorySummaryRow, displayName } from "@/data/categories";
import { BENCHMARKS } from "@/data/categories";
import type { Faq } from "@/seo/schema";

export const AFFILIATE_PATH = "/tools/tiktok-affiliate-commission-calculator";
export const AFFILIATE_DESCRIPTION = "Estimate what a TikTok Shop affiliate creator earns from product price, commission rate, video views and conversion rate.";

export const AFFILIATE_FAQS: Faq[] = [
  {
    q: "How much do TikTok Shop affiliates earn per sale?",
    a: "An affiliate earns the seller's commission rate on each order attributed to their video, LIVE or showcase. On a $30 product with a 15% commission, that is $4.50 per order. TikTok lets sellers set commissions from 1% to 80%.",
  },
  {
    q: "What is a typical TikTok Shop affiliate commission rate?",
    a: `In the TikProfitPro product database snapshot (${OVERALL.n} top-selling US products, ${DATA_WINDOW}), the median listed open commission was ${OVERALL.commission_pct.median}%, with the middle half between ${OVERALL.commission_pct.p25}% and ${OVERALL.commission_pct.p75}%. Rates differ a lot by category.`,
  },
  {
    q: "What conversion rate should I use?",
    a: "Use your own: TikTok Studio and the Affiliate Center show views and orders for your past videos, so orders divided by views is your conversion rate. We do not publish a typical conversion rate because view-to-order rates vary widely by product, price and audience.",
  },
  {
    q: "How many views do I need to earn $100 from TikTok Shop?",
    a: "Divide $100 by the commission per order, then by your conversion rate. At $4.50 per order you need about 23 orders; at a 0.5% view-to-order rate that is about 4,450 views. The calculator does this for any numbers you enter.",
  },
  {
    q: "When are TikTok Shop affiliate commissions paid?",
    a: "Commissions are settled after the order is delivered and the return window passes; returned or cancelled orders do not earn commission. Check the Affiliate Center for your settlement dates.",
  },
];

export default function AffiliateCommissionTool() {
  const [price, setPrice] = useState(String(OVERALL.price.median ?? 30));
  const [com, setCom] = useState(String(OVERALL.commission_pct.median ?? 10));
  const [views, setViews] = useState("100000");
  const [conv, setConv] = useState("0.5");
  const r = useMemo(() => affiliateEarnings({ price: +price, commissionPct: +com, views: +views, conversionPct: +conv }), [price, com, views, conv]);
  const scenarios = [10_000, 50_000, 100_000, 1_000_000].map((v) => {
    const s = affiliateEarnings({ price: +price, commissionPct: +com, views: v, conversionPct: +conv });
    return [fmtInt(v), fmtInt(s.orders), fmtMoney(s.gmv, 0), fmtMoney(s.earnings, 0)];
  });
  return (
    <ToolLayout crumbs={[{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }, { name: "Affiliate commission calculator", path: AFFILIATE_PATH }]}>
      <ToolHead path={AFFILIATE_PATH} name="TikTok Affiliate Commission Calculator" description={AFFILIATE_DESCRIPTION} faqs={AFFILIATE_FAQS} crumbs={[{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }, { name: "Affiliate commission calculator", path: AFFILIATE_PATH }]} />
      <h1 className="mt-4 text-[36px] md:text-[48px] font-semibold leading-[1.05] tracking-[-0.04em]">TikTok Affiliate Commission Calculator</h1>
      <Bluf>Estimate what a TikTok Shop affiliate creator earns: views x conversion rate gives orders, orders x price gives sales (GMV), and GMV x the commission rate gives your earnings. Price and commission start at the medians of {OVERALL.n} top-selling products; the views and conversion rate are examples to replace with your own.</Bluf>
      <div className="mt-8 grid gap-6 rounded-2xl border border-[#E9E9EC] p-5 md:grid-cols-2 md:p-6">
        <form className="space-y-4" onSubmit={(e) => e.preventDefault()} aria-label="Affiliate calculator inputs">
          <NumberField id="price" label="Product price ($)" value={price} onChange={setPrice} hint={`Median in our snapshot: ${fmtMoney(OVERALL.price.median ?? 0)}.`} />
          <NumberField id="commission" label="Commission rate (%)" value={com} onChange={setCom} suffix="%" hint={`Median listed commission: ${OVERALL.commission_pct.median}%. Sellers can set 1-80%.`} />
          <NumberField id="views" label="Expected video views" value={views} onChange={setViews} step="1" hint="Example value." />
          <NumberField id="conversion" label="Conversion rate, views to orders (%)" value={conv} onChange={setConv} suffix="%" hint="Example value: use orders / views from your own TikTok Studio data." />
        </form>
        <div className="grid content-start gap-3 sm:grid-cols-2">
          <Stat label="Estimated earnings" value={fmtMoney(r.earnings)} tone="good" />
          <Stat label="Orders" value={fmtInt(r.orders)} />
          <Stat label="Sales (GMV)" value={fmtMoney(r.gmv, 0)} />
          <Stat label="Earnings per 1,000 views" value={fmtMoney(r.earningsPerThousandViews)} />
        </div>
      </div>
      <ProductsCta />
      <Section id="earnings-by-views" title="Affiliate earnings at 10K, 50K, 100K and 1M views"
        bluf={<>At your current inputs ({fmtMoney(+price)} price, {com}% commission, {conv}% conversion), earnings scale in a straight line with views: 1 million views earn 100 times what 10,000 views do. Real results vary video to video, so treat this as a planning range.</>}>
        <DataTable caption="Estimated creator earnings by views (current inputs)" head={["Views", "Orders", "Sales (GMV)", "Creator earnings"]} rows={scenarios}
          note="Calculated from the inputs above; not observed results." />
      </Section>
      <Section id="commission-by-category" title="TikTok Shop affiliate commission rates by category"
        bluf={<>Median listed commissions ranged from {Math.min(...CATEGORIES.filter((c) => c.level === 1).map((c) => c.commission_pct.median ?? 0))}% to {Math.max(...CATEGORIES.filter((c) => c.level === 1).map((c) => c.commission_pct.median ?? 0))}% across the main categories in our snapshot ({DATA_WINDOW}). Products that list no open commission are left out of the median.</>}>
        <DataTable caption={`Listed open affiliate commission, ${BENCHMARKS.products.rows} top-selling products`} head={["Category", "Products (n)", "Median commission", "Middle half", "Median price"]}
          rows={CATEGORIES.map((c) => { const s = categorySummaryRow(c); return [displayName(c), s.n, s.commission, `${c.commission_pct.p25}% to ${c.commission_pct.p75}%`, s.price]; })}
          note="Source: TikProfitPro product database snapshot (category-level aggregates)." />
      </Section>
      <FaqBlock faqs={AFFILIATE_FAQS} />
      <SourceList ids={["affiliateCommission"]} extra={<li>Commission and price medians: TikProfitPro product database snapshot, {BENCHMARKS.products.rows} top-selling TikTok Shop US products, {DATA_WINDOW}.</li>} />
      <HubLinks current={AFFILIATE_PATH} />
    </ToolLayout>
  );
}
