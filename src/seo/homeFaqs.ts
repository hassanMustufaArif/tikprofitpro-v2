import type { Faq } from "./schema";

/** Shown in the homepage FAQ section and in its FAQPage JSON-LD (same text in both). */
export const HOME_FAQS: Faq[] = [
  {
    q: "What is TikProfitPro?",
    a: "TikProfitPro is a TikTok Shop research tool that tracks trending products, scores their virality, searches Alibaba and AliExpress for similar supplier listings, and calculates your profit margin after TikTok fees.",
  },
  {
    q: "How do I find Alibaba suppliers for TikTok Shop products?",
    a: "Click Suppliers on any trending product and TikProfitPro shows the top 3 Alibaba or AliExpress search results for it (Amazon is in beta), then estimates your margin after TikTok's referral fee and creator commission. Check each listing, order a sample and confirm specs with the supplier before buying in bulk.",
  },
  {
    q: "How is TikTok Shop profit margin calculated?",
    a: "Profit = Selling Price minus product cost, shipping, TikTok's referral fee (6% for most US categories, 5% for select jewelry and pre-owned), creator commission and ad cost. In the US, payment processing is included in the referral fee, so there is no separate 2.9% charge. Margin = Profit divided by Selling Price.",
  },
  {
    q: "How much does TikProfitPro cost?",
    a: "TikProfitPro has a free plan (top 10 products and 5 sourcing credits a month). Pro is $39/month and includes the full list of trending products, product search, 50 sourcing credits a month and the profit calculator.",
  },
];
