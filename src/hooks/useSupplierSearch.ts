import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, isApiError, API_MESSAGES } from "@/lib/api";
import { rankSuppliers } from "@/lib/productFormat";
import { track } from "@/lib/track";

/* eslint-disable @typescript-eslint/no-explicit-any -- API responses are untyped across the app */

export const SOURCING_POLL_MS = 3000;
export const SOURCING_POLL_MAX = 60;           // 60 x 3 s = 3 minutes, as before

/** Error states the supplier drawer renders as prompts; anything else is a message shown as-is. */
export type SupplierPrompt = "upgrade" | "no_credits" | "signin" | "confirm_email";

type Outcome = { results: any[] } | { error: string; errorText?: string | null };

/**
 * Supplier lookup for one product (same endpoints, credit rules and messages as before the refactor):
 * a Free user who bought this product's unlock reads its suppliers without credits; everyone else calls
 * /products/{id}/suppliers/{platform}, which reserves a credit and refunds it when nothing is found.
 * A queued (worker) job is polled with React Query's refetchInterval instead of a manual loop.
 */
export function useSupplierSearch(product: any | null, opts: { isFree: boolean; freeBlur: boolean }) {
  const qc = useQueryClient();
  const [platform, setPlatform] = useState<string | null>(null);
  const [results, setResults] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Optional server message shown with the "upgrade" / "confirm_email" prompts.
  const [errorText, setErrorText] = useState<string | null>(null);
  const [jobId, setJobId] = useState<number | null>(null);
  // Guards against a slow answer for an earlier product/platform landing after a newer request.
  const req = useRef(0);

  const reset = () => {
    req.current += 1;
    setPlatform(null); setResults(null); setError(null); setErrorText(null); setJobId(null);
  };
  useEffect(reset, [product?.id]);

  const apply = (out: Outcome) => {
    if ("results" in out) {
      // Server order is the ranking (search relevance); re-sort only when the server sent match scores. Duplicates removed.
      setResults(rankSuppliers(out.results).slice(0, 3));
      qc.invalidateQueries({ queryKey: ["user-credits-nav"] });
      qc.invalidateQueries({ queryKey: ["credits"] });
    } else {
      setError(out.error);
      setErrorText(out.errorText ?? null);
      qc.invalidateQueries({ queryKey: ["credits"] });
    }
  };

  const fromData = (data: any): Outcome => {
    if (data?.success === false) return { error: data?.message || "No matching suppliers found. Your credit was not used." };
    return { results: data?.suppliers ?? data?.results ?? (Array.isArray(data) ? data : []) };
  };

  const fromError = (err: any): Outcome => {
    if (!isApiError(err)) return { error: "Supplier search failed. Your credit was not used." };
    if (err.code === "no_credits") { track("credits_exhausted"); return { error: "no_credits" }; }
    if (err.kind === "auth") return { error: "signin" };
    if (err.kind === "confirm_email") return { error: "confirm_email", errorText: err.message };
    if (err.kind === "upgrade") return { error: "upgrade", errorText: err.message === API_MESSAGES.upgrade ? null : err.message };
    if (err.kind === "server") return { error: `${API_MESSAGES.server} Your credit was not used.` };
    return { error: err.message };
  };

  const start = useMutation({
    mutationFn: async ({ productId, platform: pl }: { productId: string; platform: string; reqId: number }) => {
      let data: any = null;
      // A Free user who bought this product's unlock gets its suppliers without credits.
      if (opts.freeBlur && opts.isFree && pl !== "amazon") {
        try {
          const access = await api.getProductAccess(productId);
          if (access?.suppliers) data = await api.getUnlockedSuppliers(productId, pl);
        } catch { data = null; }
      }
      if (data === null) data = await api.getSuppliers(productId, pl);
      return data;
    },
    onSuccess: (data, vars) => {
      if (vars.reqId !== req.current) return;
      if (data?.status === "queued" && data?.job_id) { setJobId(Number(data.job_id)); return; }
      apply(fromData(data));
    },
    onError: (err, vars) => {
      if (vars.reqId !== req.current) return;
      apply(fromError(err));
    },
  });

  // Legacy worker mode: the API answered "queued"; poll the job every 3 s for up to 3 minutes.
  const job = useQuery({
    queryKey: ["sourcing-job", jobId],
    enabled: jobId != null,
    retry: false,
    gcTime: 0,
    queryFn: () => api.getSourcingJob(jobId as number),
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      if (s === "done" || s === "no_match" || s === "failed" || query.state.error) return false;
      return query.state.dataUpdateCount >= SOURCING_POLL_MAX ? false : SOURCING_POLL_MS;
    },
  });
  useEffect(() => {
    if (jobId == null) return;
    const polls = qc.getQueryState(["sourcing-job", jobId])?.dataUpdateCount ?? 0;
    const s = job.data?.status;
    let out: Outcome | null = null;
    if (s === "done") out = { results: job.data.suppliers ?? [] };
    else if (s === "no_match") out = { error: "No suppliers found for this product yet. Your credit was not used." };
    else if (s === "failed") out = { error: "The search couldn't finish this time. Your credit was not used." };
    else if (job.error) out = fromError(job.error);
    else if (polls >= SOURCING_POLL_MAX) out = { error: "This is taking longer than usual. Reopen the product in a few minutes; it's free." };
    if (out) { setJobId(null); apply(out); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- apply/fromError are stable in effect
  }, [jobId, job.data, job.error, job.dataUpdatedAt]);

  const search = (pl: string) => {
    if (!product) return;
    // Journey tracking: the real supplier search starts here, when a marketplace is chosen.
    track("supplier_search", { id: product.id, platform: pl });
    const reqId = ++req.current;
    setPlatform(pl); setResults(null); setError(null); setErrorText(null); setJobId(null);
    start.mutate({ productId: String(product.id), platform: pl, reqId });
  };

  const loading = (start.isPending && start.variables?.reqId === req.current) || jobId != null;
  return { platform, results, error, errorText, loading, search, reset };
}
