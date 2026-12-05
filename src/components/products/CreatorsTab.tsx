import { useState } from "react";
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { track } from "@/lib/track";
import { isApiError } from "@/lib/api";
import { fmtNum, fmtUsd } from "@/lib/format";
import { Empty, SearchBox, SkeletonBar, UpgradeRow } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any -- creator rows are untyped across the app */

/** Display name: the full username for paid plans, the masked handle (or nothing) on locked Free rows. */
const creatorName = (c: any): string | null => c.username || (c.handle ? `@${c.handle}` : c.tiktok_handle ? `@${c.tiktok_handle}` : null);

export default function CreatorsTab({ data, isLoading, error, isFree, freeBlur, proPrice }: {
  data: any; isLoading: boolean; error: unknown; isFree: boolean; freeBlur: boolean; proPrice?: string;
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const creators: any[] = data?.creators ?? [];
  const rows = creators
    .filter(c => (!query || (creatorName(c) ?? "").toLowerCase().includes(query.toLowerCase()))
      && (type === "all" || (c.creator_type ?? "").toLowerCase() === type))
    .sort((a, b) => (b.gmv_total ?? 0) - (a.gmv_total ?? 0));

  return (
    <div className="app-panel overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 border-b border-border p-3">
        <SearchBox value={query} onChange={setQuery} placeholder="Search creators" />
        <div className="inline-flex h-8 items-center rounded-md border border-border p-0.5">
          {[{ id: "all", l: "All" }, { id: "ugc", l: "UGC" }, { id: "aigc", l: "AI video" }].map(f => (
            <button key={f.id} onClick={() => setType(f.id)}
              className={`h-full rounded px-2.5 text-[12px] font-medium ${type === f.id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{f.l}</button>
          ))}
        </div>
        <p className="sm:ml-auto text-[12px] text-muted-foreground">Creators making shoppable videos in the US</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-border bg-muted/40">
            <tr>
              <th className="app-th w-10 text-center">#</th>
              <th className="app-th">Creator</th>
              <th className="app-th">Type</th>
              <th className="app-th app-num">Followers</th>
              <th className="app-th app-num">Engagement</th>
              <th className="app-th app-num hidden lg:table-cell">Avg views</th>
              <th className="app-th app-num">GMV</th>
              <th className="app-th app-num hidden xl:table-cell">Video GMV</th>
              <th className="app-th app-num hidden xl:table-cell">Live GMV</th>
              <th className="app-th app-num hidden lg:table-cell">Products</th>
              <th className="app-th app-num hidden lg:table-cell">Conversion</th>
              <th className="app-th text-right">Contact</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c, i) => {
              const name = creatorName(c);
              const locked = !!(c.locked || c.contact_locked);
              return (
                <tr key={c.id ?? i} className="border-b border-border last:border-0 hover:bg-muted/40">
                  <td className="app-td text-center text-muted-foreground tabular-nums">{i + 1}</td>
                  <td className="app-td">
                    {name ? <div className="font-medium text-foreground">{name}</div>
                      : <Link to="/pricing" title="Locked on the Free plan" className="inline-flex items-center gap-1.5"><SkeletonBar w={72} /><Lock className="h-3 w-3 text-muted-foreground" /><span className="sr-only">Locked</span></Link>}
                    <div className="text-[12px] text-muted-foreground">{c.niche || "—"}</div>
                  </td>
                  <td className="app-td">
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground">{c.creator_type === "AIGC" ? "AI video" : c.creator_type ?? "—"}</span>
                  </td>
                  <td className="app-td app-num">{c.locked && c.followers != null ? "~" : ""}{fmtNum(c.followers)}</td>
                  <td className="app-td app-num">{Number(c.engagement_rate) ? `${c.engagement_rate}%` : "—"}</td>
                  <td className="app-td app-num hidden lg:table-cell">{fmtNum(c.avg_views)}</td>
                  <td className="app-td app-num font-medium text-foreground">{fmtUsd(c.gmv_total)}</td>
                  <td className="app-td app-num hidden xl:table-cell">{fmtUsd(c.video_gmv)}</td>
                  <td className="app-td app-num hidden xl:table-cell">{fmtUsd(c.live_gmv)}</td>
                  <td className="app-td app-num hidden lg:table-cell">{fmtNum(c.products_promoted)}</td>
                  <td className="app-td app-num hidden lg:table-cell">{Number(c.conversion_rate) ? `${c.conversion_rate}%` : "—"}</td>
                  <td className="app-td text-right whitespace-nowrap">
                    {locked && c.email_masked ? (
                      <Link to="/pricing" onClick={() => track("upgrade_click", { from: "creator_contact" })} className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">{c.email_masked} <Lock className="h-3 w-3" /></Link>
                    ) : isFree || locked ? (
                      <Link to="/pricing" onClick={() => track("upgrade_click", { from: "creator_contact" })} className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground"><Lock className="h-3 w-3" /> Pro</Link>
                    ) : c.contact_email && c.contact_email !== "null" ? (
                      <a href={`mailto:${c.contact_email}`} className="text-[12px] font-medium text-foreground underline underline-offset-2">Email</a>
                    ) : <span className="text-[12px] text-muted-foreground">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <Empty>{isLoading ? "Loading creators…" : error ? (isApiError(error) ? error.message : "Creators didn't load. Refresh the page to try again.") : query || type !== "all" ? "No creators match these filters." : "No creator data yet."}</Empty>}
      </div>
      {isFree && (freeBlur && data?.total_available
        ? <UpgradeRow price={proPrice} text={`${data?.with_email_shown ?? creators.filter(c => c.has_email).length} creators with emails on this page · you're seeing ${creators.length} of ${Number(data.total_available).toLocaleString()}.`} cta="Unlock contacts" />
        : <UpgradeRow price={proPrice} text="Pro unlocks creator contact details." />)}
    </div>
  );
}
