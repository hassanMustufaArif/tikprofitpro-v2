/**
 * Free-plan locks for the product drawer (Creators v2 + Free blur).
 * "Show the signal, lock the answer": counts, ranges and masked values are real (sent by the API);
 * everything behind a blur is a FAKE placeholder, because the server never sends the locked value.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Lock, Loader2, Users, Factory, ArrowUpRight, Mail } from "lucide-react";
import { api, isApiError } from "@/lib/api";
import { safeUrl } from "@/lib/safeUrl";

/* ─────────────── placeholders ─────────────── */

// Deterministic fake text per row so the blur doesn't flicker; never derived from real data.
const FAKES = ["$48.2K", "$12.9K", "$7.4K", "$103K", "$26.1K", "$9.8K", "$61.5K", "$3.3K"];
export const fakeFor = (seed: string | number, list: string[] = FAKES) => {
  const s = String(seed);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return list[h % list.length];
};

export const BlurredValue = ({ seed, fake, hint, to = "/pricing" }: { seed?: string | number; fake?: string; hint?: string; to?: string }) => (
  <Link to={to} onClick={e => e.stopPropagation()} title={hint ?? "Locked on the Free plan. Upgrade to see the exact number."}
    className="inline-flex items-center gap-1 align-middle text-foreground/80 hover:text-foreground">
    <span aria-hidden className="select-none blur-[5px] tabular-nums">{fake ?? fakeFor(seed ?? "x")}</span>
    <Lock className="h-3 w-3 shrink-0 text-muted-foreground" strokeWidth={1.75} />
    <span className="sr-only">Locked</span>
  </Link>
);

const fmtCount = (n: any) => {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return "—";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}K`;
  return String(Math.round(v));
};

/* ─────────────── unlock / upgrade actions ─────────────── */

type Offer = { available: boolean; price_label: string; pack_size: number; label: string } | null | undefined;

export const UnlockActions = ({ productId, offer, spare = 0, proLine }: { productId: string; offer: Offer; spare?: number; proLine?: string }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["product-creators", productId] });
    qc.invalidateQueries({ queryKey: ["suppliers-teaser", productId] });
    qc.invalidateQueries({ queryKey: ["products-list"] });
  };
  const buy = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api.createUnlockCheckout(productId);
      if (r?.alreadyUnlocked) refresh();
    } catch (e) {
      setErr(isApiError(e) ? e.message : "Checkout didn't start. Please try again.");
    } finally { setBusy(false); }
  };
  const claim = async () => {
    setBusy(true); setErr(null);
    try { await api.claimUnlock(productId); refresh(); }
    catch (e) { setErr(isApiError(e) ? e.message : "Couldn't use an unlock. Please try again."); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row gap-2">
        {spare > 0 ? (
          <button onClick={claim} disabled={busy} className="app-btn h-9 flex-1">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-3.5 w-3.5" />} Use 1 of your {spare} unlocks
          </button>
        ) : offer?.available ? (
          <button onClick={buy} disabled={busy} className="app-btn h-9 flex-1">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-3.5 w-3.5" />} {offer.label}
          </button>
        ) : null}
        <Link to="/pricing" className="app-btn-ghost h-9 flex-1">
          {offer?.available || spare > 0 ? "or go Pro for unlimited" : "Upgrade to Pro · $39/mo"}
        </Link>
      </div>
      <p className="text-[11px] text-muted-foreground">{proLine ?? "Pro $39/mo · cancel anytime"}</p>
      {err && <p className="text-[12px] text-destructive">{err}</p>}
    </div>
  );
};

/* ─────────────── creators ─────────────── */

const CreatorRow = ({ c, i }: { c: any; i: number }) => {
  const locked = !!c.locked;
  const hidden = locked && !c.handle;          // rows 3+ for Free: nothing but "has email"
  return (
    <tr className="border-b border-border last:border-0">
      <td className="app-td">
        {hidden ? <span aria-hidden className="select-none blur-[5px]">{fakeFor(i, ["@sarah.finds", "@cozycorner", "@dealsbyjen", "@momofthree"])}</span>
          : locked ? <span className="font-medium text-foreground">@{c.handle}</span>
          : safeUrl(c.profile_url) ? <a href={safeUrl(c.profile_url)} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline-offset-2 hover:underline">@{c.handle}</a>
          : <span className="font-medium text-foreground">@{c.handle}</span>}
        {c.match === "similar" && c.niche && !locked && <div className="text-[11px] text-muted-foreground">{c.niche}</div>}
      </td>
      <td className="app-td app-num">{hidden ? <span aria-hidden className="select-none blur-[5px]">{fakeFor(i + 7, ["120K", "48K", "9.1K", "310K"])}</span> : `${locked ? "~" : ""}${fmtCount(c.followers)}`}</td>
      <td className="app-td app-num">{hidden ? <span aria-hidden className="select-none blur-[5px]">{fakeFor(i + 3, ["1.2M", "480K", "2.9M", "75K"])}</span> : fmtCount(c.best_video_views ?? c.promo_views)}
        {!locked && safeUrl(c.best_video_url) && (
          <a href={safeUrl(c.best_video_url)} target="_blank" rel="noopener noreferrer" aria-label="Open best video" className="ml-1 inline-flex align-middle text-muted-foreground hover:text-foreground"><ArrowUpRight className="h-3 w-3" /></a>
        )}
      </td>
      <td className="app-td text-right whitespace-nowrap">
        {!locked && c.email ? (
          <a href={`mailto:${c.email}`} className="text-[12px] font-medium text-foreground underline underline-offset-2">{c.email}</a>
        ) : c.email_masked ? (
          <Link to="/pricing" className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground"><Mail className="h-3 w-3" />{c.email_masked}<Lock className="h-3 w-3" /></Link>
        ) : c.has_email ? (
          <span className="inline-flex items-center gap-1 text-[12px] text-muted-foreground"><Mail className="h-3 w-3" /><span aria-hidden className="select-none blur-[4px]">name@gmail.com</span><Lock className="h-3 w-3" /></span>
        ) : <span className="text-[12px] text-muted-foreground">—</span>}
      </td>
    </tr>
  );
};

const CreatorTable = ({ rows }: { rows: any[] }) => (
  <div className="rounded-lg border border-border overflow-hidden">
    <table className="w-full">
      <thead className="border-b border-border bg-muted/40">
        <tr>
          <th className="app-th">Creator</th>
          <th className="app-th app-num">Followers</th>
          <th className="app-th app-num">Best video</th>
          <th className="app-th text-right">Email</th>
        </tr>
      </thead>
      <tbody>{rows.map((c, i) => <CreatorRow key={i} c={c} i={i} />)}</tbody>
    </table>
  </div>
);

export const CreatorsSection = ({ productId }: { productId: string }) => {
  const { data, isLoading, error } = useQuery({
    queryKey: ["product-creators", productId],
    queryFn: () => api.getProductCreators(productId),
    staleTime: 60_000,
    retry: false,
  });
  if (isLoading) return <div className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading creators…</div>;
  if (error || !data) {
    if (isApiError(error) && error.kind === "upgrade") return null;   // product outside the Free list
    // Daily reveal quota (paid plans) or the per-IP rate limit: the server's reset time, not "didn't load".
    if (isApiError(error) && error.kind === "rate_limit") return <p className="text-[13px] text-muted-foreground">{error.message}</p>;
    return <p className="text-[13px] text-muted-foreground">Creators didn't load. Reopen the product to try again.</p>;
  }
  const exact: any[] = data.exact ?? [];
  const similar: any[] = data.similar ?? [];
  const s = data.summary ?? {};
  const findUrl = safeUrl(data.find_more?.url);
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-[14px] font-semibold text-foreground"><Users className="h-4 w-4" strokeWidth={1.75} /> Creators selling this</h3>
        <span className="text-[12px] text-muted-foreground tabular-nums">{s.text}</span>
      </div>
      {exact.length > 0 ? <CreatorTable rows={exact} /> : (
        <p className="text-[13px] text-muted-foreground">We haven't found creators for this product yet. The list updates every week.</p>
      )}
      {similar.length > 0 && (
        <>
          <div className="pt-1 text-[13px] font-medium text-foreground">Similar creators{s.similar_total ? <span className="ml-1.5 text-[12px] font-normal text-muted-foreground">{s.similar_total} in this category</span> : null}</div>
          <CreatorTable rows={similar} />
        </>
      )}
      {data.locked && (
        <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
          <div className="flex items-center gap-2 text-[13px] text-foreground">
            <Lock className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} />
            {s.exact_with_email ? <span>{s.exact_with_email} creators with emails sell this. <b>Unlock contacts</b></span>
              : <span>Handles, emails and video links are locked. <b>Unlock contacts</b></span>}
          </div>
          <UnlockActions productId={productId} offer={data.unlock} spare={data.access?.spare_unlocks ?? 0}
            proLine={`Real supplier cost, exact margin${s.exact_with_email ? `, and ${s.exact_with_email} creator emails` : ""}. Pro $39/mo · cancel anytime`} />
        </div>
      )}
      {findUrl && (
        <a href={findUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
          Find more on TikTok Affiliate Center{data.find_more?.category_hint ? ` (search "${data.find_more.category_hint}")` : ""} <ArrowUpRight className="h-3 w-3" />
        </a>
      )}
    </section>
  );
};

/* ─────────────── suppliers teaser (Free) ─────────────── */

export const SuppliersTeaser = ({ productId }: { productId: string }) => {
  const { data, isLoading } = useQuery({
    queryKey: ["suppliers-teaser", productId],
    queryFn: () => api.getSuppliersTeaser(productId),
    staleTime: 60_000,
    retry: false,
  });
  if (isLoading || !data || !data.locked) return null;
  const platforms: any[] = (data.platforms ?? []).filter((p: any) => p.count > 0);
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-[14px] font-semibold text-foreground"><Factory className="h-4 w-4" strokeWidth={1.75} /> Suppliers</h3>
      <div className="rounded-lg border border-border overflow-hidden">
        {platforms.length === 0 ? (
          <div className="px-4 py-3 text-[13px] text-muted-foreground">{data.text}</div>
        ) : platforms.map((p: any) => (
          <div key={p.platform} className="flex items-center justify-between gap-3 border-b border-border last:border-0 px-4 py-3">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-foreground capitalize">{p.platform} · {p.count} supplier{p.count === 1 ? "" : "s"}</div>
              <div className="text-[12px] text-muted-foreground">
                {p.margin ? <>Margin <span className={p.margin.label === "High" ? "app-up font-medium" : "text-foreground"}>{p.margin.label}, {p.margin.text}</span></> : "Margin after fees"}
                {p.moq_min ? ` · from ${Number(p.moq_min).toLocaleString()} units` : ""}
              </div>
            </div>
            <div className="text-right text-[12px]">
              <div className="text-muted-foreground">Unit cost</div>
              <BlurredValue seed={p.platform} fake={fakeFor(p.platform, ["$4.80", "$6.15", "$2.90", "$11.40"])} hint="Exact supplier cost and link are locked on the Free plan." />
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
        <div className="flex items-center gap-2 text-[13px] text-foreground">
          <Lock className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} />
          <span>🔒 {data.text}{data.total ? <> · <b>See exact cost</b></> : null}</span>
        </div>
        <UnlockActions productId={productId} offer={data.unlock} spare={data.access?.spare_unlocks ?? 0} />
      </div>
    </section>
  );
};
