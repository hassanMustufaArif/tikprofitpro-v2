import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import ListProductModal from "@/components/ListProductModal";
import { track } from "@/lib/track";
import { api } from "@/lib/api";
import { latestDataDate } from "@/lib/productFormat";
import { useAuth } from "@/contexts/AuthContext";
import { useProductList } from "@/hooks/useProductList";
import { useShops, useCreators } from "@/hooks/useResearchLists";
import { useUnlockReturn } from "@/hooks/useUnlockReturn";
import ProductsTab from "@/components/products/ProductsTab";
import ShopsTab from "@/components/products/ShopsTab";
import CreatorsTab from "@/components/products/CreatorsTab";
import ProductDrawer from "@/components/products/ProductDrawer";
import SupplierDrawer from "@/components/products/SupplierDrawer";
import ShopDrawer from "@/components/products/ShopDrawer";

/* eslint-disable @typescript-eslint/no-explicit-any -- product rows are untyped across the app */

type Tab = "products" | "shops" | "creators";

/** TikTok Shop research: products (server-paged), new shops and creators, plus their drawers. */
const Products = () => {
  const [activeTab, setActiveTab] = useState<Tab>("products");
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [supplierProduct, setSupplierProduct] = useState<any>(null);
  const [selectedShop, setSelectedShop] = useState<any>(null);
  const [listProductItem, setListProductItem] = useState<any>(null);

  const { user } = useAuth();
  const list = useProductList();
  const { plan, isFree, planKnown, config } = list;
  const { data: creditsData } = useQuery({ queryKey: ["credits"], queryFn: () => api.getCredits(), retry: false, enabled: !!user });
  const creditInfo = creditsData?.credits ?? creditsData ?? {};

  // Only the open tab loads; the plan is in the key so an upgrade never reuses the Free rows.
  const shops = useShops(plan, activeTab === "shops" && planKnown);
  const creators = useCreators(plan, activeTab === "creators" && planKnown);

  // Back from the one-time unlock checkout: re-read access until the webhook landed.
  useUnlockReturn();

  // Journey tracking: one product_view per opened product, whichever row or button opened it.
  useEffect(() => {
    if (selectedProduct?.id) track("product_view", { id: selectedProduct.id });
  }, [selectedProduct?.id]);

  const asOf = latestDataDate(list.items);
  const shopCount = shops.data?.shops?.length ?? 0;
  const creatorCount = creators.data?.creators?.length ?? 0;
  const tabs = [
    { id: "products", label: "Products", count: list.total ?? list.items.length },
    { id: "shops", label: "New shops", count: shopCount },
    { id: "creators", label: "Creators", count: creatorCount },
  ] as const;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 pb-20 md:pb-6">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="app-h1">TikTok Shop research</h1>
        <p className="app-sub">
          US best-sellers, the shops behind them and the creators selling them{asOf ? ` · Sales data to ${asOf}` : ""}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 border-b border-border">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`-mb-px h-10 border-b-2 text-[13px] font-medium transition-colors ${
              activeTab === t.id ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {t.label}
            {t.count > 0 && <span className="ml-1.5 text-[12px] tabular-nums text-muted-foreground">{t.count.toLocaleString()}</span>}
          </button>
        ))}
      </div>

      {activeTab === "products" && <ProductsTab list={list} onOpen={setSelectedProduct} onSuppliers={setSupplierProduct} />}
      {activeTab === "shops" && <ShopsTab data={shops.data} isLoading={shops.isLoading || !planKnown} error={shops.error} isFree={isFree} proPrice={config.offers.pro_price_label} onOpen={setSelectedShop} />}
      {activeTab === "creators" && <CreatorsTab data={creators.data} isLoading={creators.isLoading || !planKnown} error={creators.error} isFree={isFree} freeBlur={config.features.free_blur} proPrice={config.offers.pro_price_label} />}

      {selectedProduct && !supplierProduct && (
        <ProductDrawer product={selectedProduct} isFree={isFree}
          freeBlur={config.features.free_blur} creatorsV2={config.features.creators_v2}
          onClose={() => setSelectedProduct(null)}
          onSuppliers={setSupplierProduct}
          onList={p => { setSelectedProduct(null); setListProductItem(p); }} />
      )}
      {supplierProduct && (
        <SupplierDrawer product={supplierProduct} creditInfo={creditInfo} isFree={isFree}
          freeBlur={config.features.free_blur} onClose={() => setSupplierProduct(null)} />
      )}
      {selectedShop && <ShopDrawer shop={selectedShop} isFree={isFree} onClose={() => setSelectedShop(null)} />}
      {listProductItem && <ListProductModal product={listProductItem} onClose={() => setListProductItem(null)} />}
    </div>
  );
};

export default Products;
