import { useState } from "react";
import { isApiError } from "@/lib/api";
import { fmtNum, fmtUsd } from "@/lib/format";
import { Delta, Empty, LockedValue, SearchBox, UpgradeRow } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any -- shop rows are untyped across the app */

/** A shop's revenue cell: the real value, or the coarse bucket the API sends Free users. */
export const ShopRevenue = ({ s, w = 44 }: { s: any; w?: number }) =>
  s?.gmv_total == null && s?.revenue_bucket ? <LockedValue bucket={s.revenue_bucket} w={w} /> : <>{fmtUsd(s?.gmv_total)}</>;

export default function ShopsTab({ data, isLoading, error, isFree, proPrice, onOpen }: {
  data: any; isLoading: boolean; error: unknown; isFree: boolean; proPrice?: string; onOpen: (s: any) => void;
}) {
  const [query, setQuery] = useState("");
  const shops: any[] = data?.shops ?? [];
  const rows = shops
    .filter(s => !query || (s.shop_name ?? "").toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (b.gmv_total ?? 0) - (a.gmv_total ?? 0));

  return (
    <div className="app-panel overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 border-b border-border p-3">
        <SearchBox value={query} onChange={setQuery} placeholder="Search shops" />
        <p className="sm:ml-auto text-[12px] text-muted-foreground">Recently launched US shops, ranked by revenue</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-border bg-muted/40">
            <tr>
              <th className="app-th w-10 text-center">#</th>
              <th className="app-th">Shop</th>
              <th className="app-th">Seller type</th>
              <th className="app-th app-num">Revenue</th>
              <th className="app-th app-num">Items sold</th>
              <th className="app-th app-num">Avg price</th>
              <th className="app-th app-num">Video</th>
              <th className="app-th app-num">Live</th>
              <th className="app-th app-num hidden lg:table-cell">Product card</th>
              <th className="app-th app-num hidden lg:table-cell">Affiliate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.id ?? i} onClick={() => onOpen(s)} className="border-b border-border last:border-0 hover:bg-muted/40 cursor-pointer">
                <td className="app-td text-center text-muted-foreground tabular-nums">{i + 1}</td>
                <td className="app-td font-medium text-foreground whitespace-nowrap">{s.shop_name}</td>
                <td className="app-td text-muted-foreground whitespace-nowrap">{s.seller_type ?? "—"}</td>
                <td className="app-td app-num font-medium text-foreground"><ShopRevenue s={s} /><Delta v={s.gmv_growth_pct} /></td>
                <td className="app-td app-num">{fmtNum(s.product_count ?? s.item_sold)}</td>
                <td className="app-td app-num">{fmtUsd(s.avg_unit_price)}</td>
                <td className="app-td app-num">{fmtUsd(s.video_revenue)}</td>
                <td className="app-td app-num">{fmtUsd(s.live_revenue)}</td>
                <td className="app-td app-num hidden lg:table-cell">{fmtUsd(s.product_card_revenue)}</td>
                <td className="app-td app-num hidden lg:table-cell">{fmtUsd(s.affiliate_revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <Empty>{isLoading ? "Loading shops…" : error ? (isApiError(error) ? error.message : "Shops didn't load. Refresh the page to try again.") : query ? "No shops match this search." : "No shop data yet."}</Empty>}
      </div>
      {isFree && <UpgradeRow price={proPrice} text="Pro unlocks every new shop with full revenue breakdowns." />}
    </div>
  );
}
