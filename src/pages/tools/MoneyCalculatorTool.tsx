import { useMemo, useState } from "react";
import ToolLayout from "@/components/tools/ToolLayout";
import ToolHead from "@/components/tools/ToolHead";
import { Bluf, DataTable, FaqBlock, HubLinks, NumberField, ProductsCta, Section, SourceList, Stat } from "@/components/tools/parts";
import { fmtInt, fmtMoney, moneyEstimate } from "@/lib/calculators";
import { CRP_RPM_RANGE, KOLECT_NICHES, KOLECT_TIERS, SOURCES } from "@/data/sources";
import type { Faq } from "@/seo/schema";

export const MONEY_PATH = "/tools/tiktok-money-calculator";
export const MONEY_DESCRIPTION = "Estimate TikTok Creator Rewards payouts and sponsored-post rates from video views and niche, using cited, clearly labelled estimate ranges.";

export const MONEY_FAQS: Faq[] = [
  {
    q: "How much does TikTok pay per 1,000 views?",
    a: `TikTok publishes no fixed rate. Creator Rewards pays qualified views times an RPM that varies by video. Creator-reported payouts compiled by Uppbeat put it at about $${CRP_RPM_RANGE.low.toFixed(2)} to $${CRP_RPM_RANGE.high.toFixed(2)} per 1,000 qualified views, which is an estimate, not a TikTok figure.`,
  },
  {
    q: "Who can join the TikTok Creator Rewards Program?",
    a: "TikTok's Help Center lists: 18 or older, a personal account in good standing in an eligible country, at least 10,000 followers and 100,000 video views in the last 30 days, and original videos at least one minute long. A video starts earning after 1,000 qualified For You views.",
  },
  {
    q: "How much does TikTok pay for 1 million views?",
    a: `Using the reported estimate range, 1 million qualified views would pay roughly $${fmtInt(CRP_RPM_RANGE.low * 1000)} to $${fmtInt(CRP_RPM_RANGE.high * 1000)} through Creator Rewards. Views that are not qualified (under 5 seconds, not from the For You feed, or on videos under a minute) do not count.`,
  },
  {
    q: "How much should I charge for a sponsored TikTok post?",
    a: `Kolect's 2026 data on agreed fees put the median single TikTok post at $${KOLECT_TIERS[0].postMedian} for creators under 10K followers, $${KOLECT_TIERS[1].postMedian} for 10K-100K and $${KOLECT_TIERS[4].postMedian} for 1M+. Pricing by your typical views and niche is more accurate than pricing by followers.`,
  },
  {
    q: "Is this calculator's result what I will be paid?",
    a: "No. Every figure here is an estimate built from published ranges: TikTok sets Creator Rewards per video, and brands negotiate sponsored fees. Use it to sanity-check offers and plan, then compare with your own TikTok Studio data.",
  },
];

export default function MoneyCalculatorTool() {
  const [views, setViews] = useState("100000");
  const [niche, setNiche] = useState("beauty");
  const r = useMemo(() => moneyEstimate(+views, niche), [views, niche]);
  const rows = [10_000, 50_000, 100_000, 1_000_000].map((v) => {
    const m = moneyEstimate(v, niche);
    return [fmtInt(v), `${fmtMoney(m.crpLow)} - ${fmtMoney(m.crpHigh)}`, fmtMoney(m.sponsoredEstimate, 0)];
  });
  return (
    <ToolLayout crumbs={[{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }, { name: "TikTok money calculator", path: MONEY_PATH }]}>
      <ToolHead path={MONEY_PATH} name="TikTok Money Calculator" description={MONEY_DESCRIPTION} faqs={MONEY_FAQS} crumbs={[{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }, { name: "TikTok money calculator", path: MONEY_PATH }]} />
      <h1 className="mt-4 text-[36px] md:text-[48px] font-semibold leading-[1.05] tracking-[-0.04em]">TikTok Money Calculator</h1>
      <Bluf>Enter typical views per video and your niche to estimate Creator Rewards Program pay and a sponsored-post rate. Both are estimates: TikTok publishes no pay rate, so we use a cited creator-reported RPM range and published agreed-fee benchmarks per 1,000 views.</Bluf>
      <div className="mt-8 grid gap-6 rounded-2xl border border-[#E9E9EC] p-5 md:grid-cols-2 md:p-6">
        <form className="space-y-4" onSubmit={(e) => e.preventDefault()} aria-label="Money calculator inputs">
          <NumberField id="views" label="Views per video" value={views} onChange={setViews} step="1" hint="Your typical (average) views, not your best video." />
          <div>
            <label htmlFor="niche" className="block text-[14px] font-medium text-[#2A2C30]">Niche</label>
            <select id="niche" value={niche} onChange={(e) => setNiche(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-[#E1E1E5] bg-white px-3 text-[15px]">
              {KOLECT_NICHES.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
            </select>
          </div>
        </form>
        <div className="grid content-start gap-3">
          <Stat label="Creator Rewards estimate (per video)" value={`${fmtMoney(r.crpLow)} - ${fmtMoney(r.crpHigh)}`} />
          <Stat label={`Sponsored post estimate (${r.nicheLabel})`} value={fmtMoney(r.sponsoredEstimate, 0)} />
          <p className="text-[12px] mk-muted">Estimates. Creator Rewards assumes every view is a qualified view on an eligible 1-minute+ video; sponsored rate = views / 1,000 x ${r.perThousandViews.toFixed(2)} (Kolect median for {r.nicheLabel}).</p>
        </div>
      </div>
      <ProductsCta />
      <Section id="earnings-table" title="TikTok earnings at 10K, 50K, 100K and 1M views"
        bluf={<>At {fmtInt(1_000_000)} qualified views, Creator Rewards would pay about {fmtMoney(CRP_RPM_RANGE.low * 1000, 0)} to {fmtMoney(CRP_RPM_RANGE.high * 1000, 0)} on the reported range. A sponsored post priced on views usually pays far more per view than Creator Rewards, which is why brand deals and TikTok Shop commissions matter more for most creators.</>}>
        <DataTable caption={`Estimated earnings by views (${r.nicheLabel} niche for sponsored posts)`} head={["Views", "Creator Rewards (estimate)", "Sponsored post (estimate)"]} rows={rows}
          note="Estimates from the cited ranges below, not TikTok rates." />
      </Section>
      <Section id="sponsored-tiers" title="Sponsored TikTok post rates by follower tier"
        bluf={<>Kolect's agreed-fee data (Aug 2025 to Oct 2026) put the median single post at ${KOLECT_TIERS[0].postMedian} under 10K followers and ${KOLECT_TIERS[4].postMedian} above 1M: fees grow far more slowly than audience size.</>}>
        <DataTable caption="Median agreed fee for one sponsored TikTok post (estimate, Kolect)" head={["Follower tier", "Median fee", "Middle half"]}
          rows={KOLECT_TIERS.map((t) => [t.label, fmtMoney(t.postMedian, 0), `${fmtMoney(t.postP25, 0)} - ${fmtMoney(t.postP75, 0)}`])} />
      </Section>
      <Section id="niches" title="Sponsored post value per 1,000 views by niche"
        bluf="Health and fitness, tech and fashion creators had the highest agreed fee per 1,000 average views in Kolect's data; entertainment the lowest.">
        <DataTable caption="Agreed fee per 1,000 average views, by creator niche (estimate, Kolect)" head={["Niche", "Per 1,000 views", "Median fee per collaboration"]}
          rows={KOLECT_NICHES.map((n) => [n.label, fmtMoney(n.perThousandViews), fmtMoney(n.medianFee, 0)])} />
      </Section>
      <FaqBlock faqs={MONEY_FAQS} />
      <SourceList ids={["crpRules", "crpRpm", "kolectRates"]} />
      <p className="mt-2 text-[12px] mk-muted">Uppbeat's original roundup: <a className="underline" href="https://uppbeat.io/blog/tiktok/tiktok-pay-for-1-million-views" target="_blank" rel="noopener">uppbeat.io</a> (cited by {SOURCES.crpRpm.label.split(":")[0]}).</p>
      <HubLinks current={MONEY_PATH} />
    </ToolLayout>
  );
}
