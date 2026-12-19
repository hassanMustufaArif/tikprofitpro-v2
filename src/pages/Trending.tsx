import { Link } from "react-router-dom";
import ToolLayout from "@/components/tools/ToolLayout";
import SEOHead from "@/components/SEOHead";
import { Bluf, FaqBlock, HubLinks, ProductsCta, Section, SourceList } from "@/components/tools/parts";
import { STATIC_ROUTES } from "@/seo/routes";
import { articleLd, breadcrumbLd, faqLd, type Faq } from "@/seo/schema";
import { href } from "@/seo/site";
import { VERIFIED_REFERRAL_PCT } from "@/data/sources";
import { fmtInt, fmtMoney } from "@/lib/calculators";
import TRENDING from "@/data/trending.json";

export const TRENDING_PATH = "/trending";

type Item = {
  id: string; name: string; brand: string | null; category: string; subcategory: string;
  price: number; sold7d: number; sold30d: number | null; pace: number | null;
  rating: number | null; reviews: number | null; url: string;
};

const DATA = TRENDING as { week_ending: string; products_checked: number; top: Item[]; risers: Item[]; category_leaders: Item[] };
const WEEK = new Date(`${DATA.week_ending}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const TITLE = `Trending TikTok Shop Products This Week (US, week to ${WEEK})`;

// Example margin rule, labelled on the page: price minus the 6% referral fee, an example 10% creator
// commission and a 30% target margin leaves what you can pay for product + shipping.
const EXAMPLE_COMMISSION = 10;
const TARGET_MARGIN = 30;
const maxLanded = (price: number) => price * (1 - (VERIFIED_REFERRAL_PCT + EXAMPLE_COMMISSION + TARGET_MARGIN) / 100);

const top = DATA.top;
const first = top[0];
const unbranded = top.filter((i) => !i.brand);
const cats = [...new Set(top.map((i) => i.category))];
const beautyHealth = top.filter((i) => i.category === "Beauty & Personal Care" || i.category === "Health").length;

const paceText = (p: number | null) =>
  p == null ? "new, not enough history" : p >= 1.15 ? `${p.toFixed(1)}x faster` : p <= 0.85 ? `slowing (${p.toFixed(1)}x)` : "steady";

export const TRENDING_FAQS: Faq[] = [
  {
    q: "What is trending on TikTok Shop this week?",
    a: `In the US, the best-selling product in the seven days to ${WEEK} was ${first.name}, with about ${fmtInt(first.sold7d)} units sold. ${beautyHealth} of the top ${top.length} were beauty or health products. The full top ${top.length} list is on this page and is updated every week.`,
  },
  {
    q: "How do you measure what is trending?",
    a: "We rank products by units sold in the last seven days, estimated from the public sold counter on each TikTok Shop US product page and tracked day by day. Lifetime sales are not used, so old best sellers do not crowd out what is selling now.",
  },
  {
    q: "Should I sell a product just because it is trending?",
    a: `No. A trending product only helps if you can still make money on it after TikTok's ${VERIFIED_REFERRAL_PCT}% referral fee, creator commission, shipping and ads. Branded products cannot be copied. Check the maximum landed cost column and run your own numbers in the free profit calculator first.`,
  },
  {
    q: "How often is this list updated?",
    a: "Every week. The date in the title shows the last day of the seven-day window the numbers cover.",
  },
];

const linkCls = "font-medium text-[#0B0B0C] underline underline-offset-2";

function ProductTable({ caption, items, showPace = true }: { caption: string; items: Item[]; showPace?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#E9E9EC]">
      <table className="w-full min-w-[720px] text-left text-[14px]">
        <caption className="px-4 pt-4 text-left text-[13px] font-medium text-[#55595F] caption-top">{caption}</caption>
        <thead>
          <tr className="border-b border-[#ECECEE]">
            {["#", "Product", "Category", "Price", "Units sold, 7 days", ...(showPace ? ["Pace vs earlier weeks"] : []), "Max landed cost (example)"].map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-medium text-[#55595F]">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((i, n) => (
            <tr key={i.id} className="border-b border-[#F1F1F3] last:border-0">
              <td className="px-4 py-3 mk-num">{n + 1}</td>
              <td className="px-4 py-3">
                <a href={i.url} rel="nofollow noopener" target="_blank" className={linkCls}>{i.name}</a>
                <span className="block text-[12px] mk-muted">{i.brand ? `Brand: ${i.brand}` : "Unbranded"}{i.rating ? ` · ${i.rating} stars` : ""}{i.reviews ? ` (${fmtInt(i.reviews)} reviews)` : ""}</span>
              </td>
              <td className="px-4 py-3">{i.category}</td>
              <td className="px-4 py-3 mk-num">{fmtMoney(i.price)}</td>
              <td className="px-4 py-3 mk-num">{fmtInt(i.sold7d)}</td>
              {showPace && <td className="px-4 py-3">{paceText(i.pace)}</td>}
              <td className="px-4 py-3 mk-num">{fmtMoney(maxLanded(i.price))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Trending() {
  const meta = STATIC_ROUTES[TRENDING_PATH];
  const crumbs = [{ name: "Home", path: "/" }, { name: "Trending products", path: TRENDING_PATH }];
  return (
    <ToolLayout crumbs={crumbs}>
      <SEOHead title={meta.title} description={meta.description} path={TRENDING_PATH} type="article" modifiedTime={DATA.week_ending}
        jsonLd={[
          articleLd({ headline: TITLE, description: meta.description, path: TRENDING_PATH, datePublished: DATA.week_ending, dateModified: DATA.week_ending, section: "Trends", author: "Muhammad Arif" }),
          faqLd(TRENDING_FAQS),
          breadcrumbLd(crumbs),
        ]} />
      <h1 className="mt-4 text-[34px] md:text-[46px] font-semibold leading-[1.06] tracking-[-0.04em]">{TITLE}</h1>
      <p className="mt-3 text-[14px] mk-muted">By Muhammad Arif · Updated {WEEK} · {DATA.products_checked} best-selling US products checked</p>
      <Bluf>
        The best-selling TikTok Shop US product in the seven days to {WEEK} was {first.name} ({fmtMoney(first.price)}), with about {fmtInt(first.sold7d)} units sold. {beautyHealth} of the top {top.length} were beauty or health products, and {unbranded.length} of the {top.length} were unbranded, which matters if you want a product you can source yourself.
      </Bluf>

      <Section id="top" title={`Top ${top.length} TikTok Shop products by sales this week`}
        bluf={`Ranked by estimated units sold in the last seven days, not lifetime sales. Products span ${cats.length} categories. The last column is an example of what you could pay for product and shipping and still keep a ${TARGET_MARGIN}% margin.`}>
        <ProductTable caption={`TikTok Shop US best sellers, seven days to ${WEEK}`} items={top} />
        <p className="mt-3 text-[13px] mk-muted">
          Max landed cost (example) = price minus TikTok's {VERIFIED_REFERRAL_PCT}% referral fee, an example {EXAMPLE_COMMISSION}% creator commission and a {TARGET_MARGIN}% target margin, before ads.
          Pace compares this week's units with the average week in the previous 23 days. Change the inputs in the <Link className="underline" to={href("/tools/tiktok-shop-profit-calculator")}>profit calculator</Link>.
        </p>
      </Section>

      {DATA.risers.length > 0 && (
        <Section id="rising" title="Which TikTok Shop products are picking up speed?"
          bluf="These products sold at least 1.5 times their usual weekly pace this week and have at least two weeks of tracked history, so the jump is not just a new listing.">
          <ProductTable caption="Fastest-rising TikTok Shop US products this week" items={DATA.risers} />
        </Section>
      )}

      <Section id="categories" title="Best seller in each category this week"
        bluf="One product per main category, so you can see what is moving outside beauty and health.">
        <ProductTable caption={`Top product per category, seven days to ${WEEK}`} items={DATA.category_leaders} showPace={false} />
      </Section>

      <Section id="how-to-use" title="How to use this list before you pick a product"
        bluf="Treat the list as a starting point. A product that sells well for someone else can still lose money for you.">
        <ol className="list-decimal space-y-2 pl-5 text-[15px] leading-relaxed">
          <li><strong>Skip branded products you cannot sell.</strong> A brand name means one seller owns it. Look for the problem it solves and the unbranded versions instead.</li>
          <li><strong>Check the landed cost.</strong> If you cannot buy and ship the product for less than the example max landed cost, the margin is gone before ads.</li>
          <li><strong>Check the pace.</strong> A product selling faster than its usual week still has room. One that is slowing may be close to its peak.</li>
          <li><strong>Run your own numbers.</strong> Fees and commissions are explained in our guide to <Link className="underline" to="/blog/tiktok-shop-fees-us-sellers/">TikTok Shop fees for US sellers</Link>.</li>
        </ol>
      </Section>

      <Section id="method" title="Method and limits"
        bluf={`${DATA.products_checked} products from TikTok Shop's US best-seller ranking and the top sellers of 24 main categories, checked on ${WEEK}.`}>
        <ul className="list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-[#2A2C30]">
          <li>Units sold are estimates from the public sold counter on each TikTok Shop US product page, tracked daily by a third-party tracker. They are not TikTok's official figures.</li>
          <li>Duplicate listings of the same product are counted once, using the listing with the most sales.</li>
          <li>Prices are the listed price on the day we checked; discounts and variants can change them.</li>
          <li>Pace is shown only for products with at least 14 days of tracked history.</li>
          <li>Supplier costs are not known, so the landed-cost column is an example, not a measured margin.</li>
        </ul>
      </Section>

      <ProductsCta />
      <FaqBlock faqs={TRENDING_FAQS} />
      <SourceList ids={["referralFees"]} extra={<li>Sales and prices: public TikTok Shop US product pages, checked {WEEK}.</li>} />
      <HubLinks current={TRENDING_PATH} />
    </ToolLayout>
  );
}
