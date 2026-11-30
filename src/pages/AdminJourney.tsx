// src/pages/AdminJourney.tsx  -> route: /admin/journey
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

const BASE_URL = "https://api.tikprofitpro.shop";

type Step = { label: string; event: string; count: number; pct_of_prev: number | null };
type UserRow = { email: string; first_seen: string; last_seen: string; events: number; last_event: string; furthest_step: string; paid: boolean };
type Recent = { created_at: string; actor: string; event: string; path: string | null; props: Record<string, unknown> };
type Data = { days: number; total_events: number; truncated: boolean; funnel: Step[]; daily: { day: string; visits: number; signups: number }[]; users: UserRow[]; recent: Recent[] };

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};
const daysSince = (iso: string) => (Date.now() - new Date(iso).getTime()) / 86400000;

export default function AdminJourney() {
  const [key, setKey] = useState(sessionStorage.getItem("tpp_admin_key") ?? "");
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    if (!key) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${BASE_URL}/admin/journey?days=${days}`, { headers: { "X-Admin-Key": key } });
      if (!res.ok) throw new Error(res.status === 403 ? "Wrong admin key." : await res.text());
      setData(await res.json());
      sessionStorage.setItem("tpp_admin_key", key);
    } catch (e: any) {
      setData(null);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (key) load(); /* eslint-disable-next-line */ }, [days]);

  const top = data?.funnel[0]?.count || 1;
  const stalled = data?.users.filter((u) => !u.paid && daysSince(u.last_seen) > 3) ?? [];

  return (
    <div className="space-y-8 p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">User journey</h1>
          <p className="text-sm text-muted-foreground">Where visitors go from first visit to paid.</p>
        </div>
        <div className="flex gap-2">
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Admin key"
            className="h-9 rounded-md border border-border bg-card px-3 text-sm" />
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}
            className="h-9 rounded-md border border-border bg-card px-2 text-sm">
            {[7, 30, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}
          </select>
          <button onClick={load} className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">Load</button>
        </div>
      </div>

      {loading && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
      {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}

      {data && (
        <>
          {data.truncated && <p className="text-xs text-amber-400">Showing the newest 20,000 events only. Pick a shorter range.</p>}

          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-4 font-semibold">Funnel</h2>
            <div className="space-y-3">
              {data.funnel.map((s) => (
                <div key={s.event}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{s.label}</span>
                    <span className="text-muted-foreground">
                      {s.count}{s.pct_of_prev !== null && ` (${s.pct_of_prev}% of previous step)`}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted">
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${(s.count / top) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-1 font-semibold">Stalled users ({stalled.length})</h2>
            <p className="mb-3 text-xs text-muted-foreground">Signed up, not paid, silent for more than 3 days. Email these first.</p>
            {stalled.length === 0 ? <p className="text-sm text-muted-foreground">None right now.</p> : (
              <ul className="space-y-1 text-sm">
                {stalled.map((u) => (
                  <li key={u.email} className="flex justify-between">
                    <span>{u.email}</span>
                    <span className="text-muted-foreground">stopped at "{u.furthest_step}", {ago(u.last_seen)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-left text-muted-foreground">
                <tr><th className="p-3">User</th><th className="p-3">Furthest step</th><th className="p-3">Events</th><th className="p-3">Last seen</th><th className="p-3">Last event</th></tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.email} className="border-t border-border">
                    <td className="p-3 font-medium">{u.email}</td>
                    <td className="p-3">{u.paid ? "Paid" : u.furthest_step}</td>
                    <td className="p-3">{u.events}</td>
                    <td className="p-3 text-muted-foreground">{ago(u.last_seen)}</td>
                    <td className="p-3 text-muted-foreground">{u.last_event}</td>
                  </tr>
                ))}
                {data.users.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No signed-in activity yet.</td></tr>}
              </tbody>
            </table>
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="mb-3 font-semibold">Daily visitors and signups</h2>
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground"><tr><th className="pb-2">Day</th><th>Visitors</th><th>Signups</th></tr></thead>
                <tbody>
                  {[...data.daily].reverse().slice(0, 14).map((d) => (
                    <tr key={d.day} className="border-t border-border"><td className="py-1.5">{d.day}</td><td>{d.visits}</td><td>{d.signups}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="mb-3 font-semibold">Live activity</h2>
              <ul className="max-h-80 space-y-2 overflow-auto text-sm">
                {data.recent.map((r, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="truncate"><b>{r.event}</b> by {r.actor.includes("@") ? r.actor : "visitor"} {r.path && <span className="text-muted-foreground">on {r.path}</span>}</span>
                    <span className="shrink-0 text-muted-foreground">{ago(r.created_at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
