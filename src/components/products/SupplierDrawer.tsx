import { Link } from "react-router-dom";
import { ExternalLink, Loader2 } from "lucide-react";
import { track } from "@/lib/track";
import { safeUrl } from "@/lib/safeUrl";
import { calcProfit, DEFAULT_CREATOR_PCT, DEFAULT_REFERRAL_PCT } from "@/lib/fees";
import { displayPrice } from "@/lib/productFormat";
import { useSupplierSearch } from "@/hooks/useSupplierSearch";
import { Drawer, DrawerHeader, Empty, Thumb } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any -- product rows are untyped across the app */

const PLATFORMS = [
  { id: "alibaba",    label: "Alibaba",    note: "Factories, bulk" },
  { id: "aliexpress", label: "AliExpress", note: "Small orders" },
  { id: "amazon",     label: "Amazon (beta)", note: "US retail" },
];

const PROMPTS = ["upgrade", "no_credits", "signin", "confirm_email"];

/** Supplier lookup drawer. Behaviour (credits, messages, top 3) unchanged by the refactor. */
export default function SupplierDrawer({ product, creditInfo, isFree, freeBlur, onClose }: {
  product: any; creditInfo: any; isFree: boolean; freeBlur: boolean; onClose: () => void;
}) {
  const s = useSupplierSearch(product, { isFree, freeBlur });
  const close = () => { s.reset(); onClose(); };
  const results = s.results;
  const hasMatch = !!results?.some((r: any) => r?.similarity != null);

  return (
    <Drawer onClose={close} width={620}>
      <DrawerHeader
        onClose={close}
        left={<Thumb src={product.image_storage_url || product.thumbnail_url} alt={product.product_name} size={44} />}
        title="Suppliers"
        sub={<span className="line-clamp-1">{product.product_name}</span>}
      />
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex h-9 items-center rounded-md border border-border p-0.5">
            {PLATFORMS.map(pl => (
              <button key={pl.id} disabled={s.loading} onClick={() => s.search(pl.id)}
                className={`h-full rounded px-3 text-[13px] font-medium transition-colors disabled:opacity-50 ${
                  s.platform === pl.id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
                {pl.label}
              </button>
            ))}
          </div>
          {creditInfo?.credits_total != null && (
            <span className="text-[12px] text-muted-foreground tabular-nums">{creditInfo.credits_remaining ?? 0} of {creditInfo.credits_total} credits</span>
          )}
        </div>
        <p className="text-[12px] text-muted-foreground">
          Top 3 results from Alibaba/AliExpress photo search. Check the listing before ordering. A credit is only used when suppliers are found, and reopening a product you've already checked is free.
        </p>

        {!s.platform && !s.loading && (
          <div className="rounded-lg border border-dashed border-border py-10 text-center text-[13px] text-muted-foreground">
            Choose a marketplace to see supplier results.{" "}<span className="block mt-1 text-[12px]">Amazon search is in beta.</span>
          </div>
        )}

        {s.loading && (
          <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Looking up suppliers…
          </div>
        )}

        {s.error === "upgrade" && (
          <div className="rounded-lg border border-border p-4 flex items-center justify-between gap-3">
            <span className="text-[13px]">{s.errorText || "Supplier lookups for this product are on paid plans."}</span>
            <Link to="/pricing" onClick={() => track("upgrade_click", { from: "supplier_upgrade" })} className="app-btn">See plans</Link>
          </div>
        )}
        {s.error === "signin" && (
          <div className="rounded-lg border border-border p-4 flex items-center justify-between gap-3">
            <span className="text-[13px]">Log in to look up suppliers. New accounts get free credits.</span>
            <Link to="/login" className="app-btn">Log in</Link>
          </div>
        )}
        {s.error === "confirm_email" && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-1">
            <div className="text-[13px] font-medium text-amber-900">{s.errorText || "Confirm your email to use credits"}</div>
            <div className="text-[12px] text-amber-800">Open the confirmation link we emailed you, then try again. No credit was used.</div>
          </div>
        )}
        {s.error === "no_credits" && (
          <div className="rounded-lg border border-border p-4 flex items-center justify-between gap-3">
            <span className="text-[13px]">
              You've used all {creditInfo?.credits_total ?? ""} credits{creditInfo?.period_end ? `. They reset ${new Date(creditInfo.period_end).toLocaleDateString()}` : ""}.
            </span>
            <Link to="/pricing" onClick={() => track("upgrade_click", { from: "supplier_no_credits" })} className="app-btn">Upgrade</Link>
          </div>
        )}
        {s.error && !PROMPTS.includes(s.error) && (
          <div className="rounded-lg border border-border bg-muted/40 p-4 text-[13px] text-foreground">{s.error}</div>
        )}

        {results && results.length > 0 && (
          <div className="rounded-lg border border-border overflow-hidden">
            <table className="w-full">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th className="app-th">Supplier</th>
                  <th className="app-th app-num">Unit cost</th>
                  <th className="app-th app-num">Min order</th>
                  {hasMatch && <th className="app-th app-num">Match</th>}
                  <th className="app-th app-num">Margin</th>
                  <th className="app-th" />
                </tr>
              </thead>
              <tbody>
                {results.map((r: any, i: number) => {
                  const unit = Number(r.unit_cost_min);
                  const sell = displayPrice(product);
                  const est = Number.isFinite(unit) && unit > 0 && sell != null
                    ? calcProfit({ sellingPrice: sell, productCost: unit, referralPct: DEFAULT_REFERRAL_PCT, creatorPct: DEFAULT_CREATOR_PCT })
                    : null;
                  return (
                    <tr key={i} className="border-b border-border last:border-0 align-top">
                      <td className="app-td">
                        <div className="flex items-center gap-2.5">
                          {r.image_url && <Thumb src={r.image_url} alt={r.product_title || ""} size={36} />}
                          <div className="min-w-0">
                            <div className="line-clamp-1 font-medium text-foreground">{r.supplier_name || r.name || `Supplier ${i + 1}`}</div>
                            {r.product_title && <div className="line-clamp-1 text-[12px] text-muted-foreground">{r.product_title}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="app-td app-num font-medium text-foreground">{Number.isFinite(unit) && unit > 0 ? `$${unit.toFixed(2)}` : "—"}</td>
                      <td className="app-td app-num">{r.moq ? Number(r.moq).toLocaleString() : "—"}</td>
                      {/* Photo matching is off (SOURCING_MATCHING=off): rows are unscored, so the column only shows when a score exists. */}
                      {hasMatch && <td className="app-td app-num">{r.similarity != null ? `${Math.round(Number(r.similarity) * 100)}%` : "—"}</td>}
                      <td className="app-td app-num">
                        {est ? (
                          <>
                            <span className={est.margin >= 30 ? "app-up font-medium" : est.margin >= 15 ? "text-foreground" : "app-down"}>{est.margin.toFixed(0)}%</span>
                            <div className="text-[11px] text-muted-foreground">${est.profitPerUnit.toFixed(2)}/unit</div>
                          </>
                        ) : "—"}
                      </td>
                      <td className="app-td text-right">
                        {safeUrl(r.supplier_url) && (
                          <a href={safeUrl(r.supplier_url)} target="_blank" rel="noopener noreferrer" aria-label="Open supplier"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted hover:text-foreground">
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="border-t border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
              Margin after the 6% TikTok fee and 15% creator commission, before shipping. Order a sample before buying in bulk.
            </div>
          </div>
        )}
        {results?.length === 0 && <Empty>No suppliers found.</Empty>}
      </div>
    </Drawer>
  );
}
