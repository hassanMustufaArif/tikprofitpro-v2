import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { api } from "@/lib/api";
import { safeUrl } from "@/lib/safeUrl";
import { fmtNum, fmtUsd } from "@/lib/format";
import { readProductPage, shopFootprint } from "@/lib/productPaging";
import { Delta, Drawer, DrawerHeader, Stat } from "./ui";
import { ShopRevenue } from "./ShopsTab";
import { rowFigures } from "@/lib/productRow";

/* eslint-disable @typescript-eslint/no-explicit-any -- shop rows are untyped across the app */

const FOOTPRINT_ROWS = 100;

export default function ShopDrawer({ shop, isFree, onClose }: { shop: any; isFree: boolean; onClose: () => void }) {
  // Paid plans: this shop's products in the catalogue, from the server's exact shop filter
  // (the list on screen is only one page now, so it can't answer this any more).
  const { data } = useQuery({
    queryKey: ["shop-products", shop.shop_name],
    enabled: !isFree && !!shop.shop_name,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => readProductPage(
      await api.getProducts({ shop_name: String(shop.shop_name), limit: String(FOOTPRINT_ROWS), offset: "0" }), 0, FOOTPRINT_ROWS),
  });
  const rows = data?.rows ?? [];
  const { winShort, revVal } = rowFigures(rows);
  const footprint = rows.length ? shopFootprint(rows, shop.shop_name, revVal) : null;
  const count = data ? (data.total ?? (footprint?.count ?? 0)) : null;

  return (
    <Drawer onClose={onClose} width={480}>
      <DrawerHeader onClose={onClose} title={shop.shop_name} sub={shop.seller_type} />
      <div className="p-5 space-y-5">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border [&>*]:bg-card">
          <Stat label="Revenue" value={<ShopRevenue s={shop} w={64} />} sub={<Delta v={shop.gmv_growth_pct} />} />
          {/* was product_count ?? item_sold: a product count shown as "items sold" */}
          <Stat label="Items sold" value={fmtNum(shop.item_sold)} />
          <Stat label="Avg unit price" value={fmtUsd(shop.avg_unit_price)} />
          <Stat label="Video revenue" value={fmtUsd(shop.video_revenue)} />
          <Stat label="Live revenue" value={fmtUsd(shop.live_revenue)} />
          <Stat label="Product card revenue" value={fmtUsd(shop.product_card_revenue)} />
          <Stat label="Own account revenue" value={fmtUsd(shop.self_operated_revenue)} />
          <Stat label="Affiliate revenue" value={fmtUsd(shop.affiliate_revenue)} />
          {count != null && count > 0 && <>
            <Stat label="Products in our list" value={`${count.toLocaleString()}${data?.hasMore && data.total == null ? "+" : ""}`} />
            <Stat label={`Their revenue in our list (${winShort})`} value={fmtUsd(footprint?.revenue)} />
          </>}
        </div>
        {safeUrl(shop.shop_url) && (
          <a href={safeUrl(shop.shop_url)} target="_blank" rel="noopener noreferrer" className="app-btn h-10 w-full">
            Open shop <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </Drawer>
  );
}
