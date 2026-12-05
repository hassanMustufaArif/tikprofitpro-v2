import { useMemo, useState } from "react";
import { NumberField, Stat } from "@/components/tools/parts";
import { fmtMoney, fmtPct, shopProfit } from "@/lib/calculators";
import { VERIFIED_REFERRAL_PCT } from "@/data/sources";

/** Stripped-down calculator for <iframe> embeds: no navbar or footer, one credit link. */
export default function EmbedProfitCalculator() {
  const [price, setPrice] = useState("29.99");
  const [cost, setCost] = useState("7.50");
  const [ship, setShip] = useState("5.00");
  const [fee, setFee] = useState(String(VERIFIED_REFERRAL_PCT));
  const [aff, setAff] = useState("10");
  const r = useMemo(() => shopProfit({ price: +price, supplierCost: +cost, shipping: +ship, referralPct: +fee, affiliatePct: +aff }), [price, cost, ship, fee, aff]);
  return (
    <main className="mk-page min-h-screen p-4 text-[#0B0B0C]">
      <h1 className="text-[18px] font-semibold">TikTok Shop profit calculator</h1>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <NumberField id="e-price" label="Selling price ($)" value={price} onChange={setPrice} />
        <NumberField id="e-cost" label="Supplier unit cost ($)" value={cost} onChange={setCost} />
        <NumberField id="e-ship" label="Shipping per unit ($)" value={ship} onChange={setShip} />
        <NumberField id="e-fee" label="TikTok referral fee (%)" value={fee} onChange={setFee} suffix="%" />
        <NumberField id="e-aff" label="Affiliate commission (%)" value={aff} onChange={setAff} suffix="%" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Stat label="Net profit / unit" value={fmtMoney(r.netProfit)} tone={r.netProfit >= 0 ? "good" : "bad"} />
        <Stat label="Margin" value={fmtPct(r.marginPct)} />
        <Stat label="Break-even ROAS" value={r.breakEvenRoas ? r.breakEvenRoas.toFixed(2) : "-"} />
      </div>
      <p className="mt-3 text-[11px] text-[#6B6F76]">Default fee: {VERIFIED_REFERRAL_PCT}% (TikTok Shop US, most categories). Estimates before tax.</p>
      <p className="mt-2 text-[12px]">
        Powered by{" "}
        <a href="https://tikprofitpro.shop/tools/tiktok-shop-profit-calculator/" target="_blank" className="font-medium underline">TikProfitPro</a>
      </p>
    </main>
  );
}
