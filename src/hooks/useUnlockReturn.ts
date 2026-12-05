import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "@/lib/api";

export const UNLOCK_WATCH_INTERVAL_MS = 3000;
export const UNLOCK_WATCH_MAX_MS = 120_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const landed = (a: any) => !!(a?.creators || a?.suppliers || (a?.spare_unlocks ?? 0) > 0);

/**
 * Back from the one-time unlock checkout (/products?unlock=success&product=<id>): re-read the product's
 * access every 3 s (React Query refetchInterval) until the webhook has landed or 2 minutes pass, then
 * refresh the list and the drawer locks for that product.
 */
export function useUnlockReturn() {
  const qc = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  // null = not watching; "" = watching without a product id (refresh once).
  const [productId, setProductId] = useState<string | null>(null);
  const startedAt = useRef(0);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("unlock") !== "success") return;
    startedAt.current = Date.now();
    setProductId(q.get("product") || "");
    navigate(location.pathname, { replace: true });
  }, [location.search, location.pathname, navigate]);

  const access = useQuery({
    queryKey: ["product-access", productId],
    enabled: !!productId,
    retry: false,
    staleTime: 0,
    queryFn: () => api.getProductAccess(productId as string),
    refetchInterval: (query) =>
      landed(query.state.data) || Date.now() - startedAt.current > UNLOCK_WATCH_MAX_MS ? false : UNLOCK_WATCH_INTERVAL_MS,
  });

  const done = productId === "" || landed(access.data);
  useEffect(() => {
    if (productId === null || !done) return;
    qc.invalidateQueries({ queryKey: ["products-list"] });
    if (productId) {
      qc.invalidateQueries({ queryKey: ["product-creators", productId] });
      qc.invalidateQueries({ queryKey: ["suppliers-teaser", productId] });
    }
    setProductId(null);
  }, [done, productId, qc]);

  // Give up after the watch window (the webhook may simply be late; reopening the product re-reads it).
  useEffect(() => {
    if (!productId) return;
    const t = setTimeout(() => setProductId(null), UNLOCK_WATCH_MAX_MS + UNLOCK_WATCH_INTERVAL_MS);
    return () => clearTimeout(t);
  }, [productId]);

  return productId !== null;
}
