"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Bell, RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ApiRequest } from "@/services/api-client";

type Item = { id: string; title: string; message: string; priority: string; mobile: string; created_at: string; delivery_count: number; failed_count: number };
type Metrics = { total: number; unread: number; last_24_hours: number; failed_deliveries: number };

export function NotificationsPage({ request, onBack }: { request: ApiRequest; onBack: () => void }) {
  const [items, setItems] = useState<Item[]>([]); const [metrics, setMetrics] = useState<Metrics | null>(null); const [loading, setLoading] = useState(true); const [title, setTitle] = useState(""); const [message, setMessage] = useState("");
  const requestId = useRef(0);
  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const [history, summary] = await Promise.all([request<{ notifications?: Item[] }>("/admin/notifications"), request<{ metrics?: Metrics }>("/admin/notifications/metrics")]);
      if (id === requestId.current) { setItems(history.notifications || []); setMetrics(summary.metrics || null); }
    } finally { if (id === requestId.current) setLoading(false); }
  }, [request]);
  useEffect(() => {
    let active = true;
    const id = ++requestId.current;
    Promise.all([request<{ notifications?: Item[] }>("/admin/notifications"), request<{ metrics?: Metrics }>("/admin/notifications/metrics")])
      .then(([history, summary]) => { if (active && id === requestId.current) { setItems(history.notifications || []); setMetrics(summary.metrics || null); } })
      .finally(() => { if (active && id === requestId.current) setLoading(false); });
    return () => { active = false; };
  }, [request]);
  const send = async (event: FormEvent) => { event.preventDefault(); if (!title.trim() || !message.trim()) return; await request("/admin/notifications/campaigns", { method: "POST", body: JSON.stringify({ title, message, category: "SYSTEM", priority: "NORMAL" }) }); setTitle(""); setMessage(""); await load(); };
  return <main className="min-h-screen bg-[#f3f7f5] p-5 text-slate-950 md:p-10"><div className="mx-auto max-w-6xl"><header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.16em] text-emerald-700">Operations / notifications</p><h1 className="mt-2 text-3xl font-black">Notification center</h1><p className="mt-2 text-sm text-slate-600">In-app delivery history and controlled broadcasts.</p></div><div className="flex gap-2"><Button variant="outline" onClick={onBack}>Back</Button><Button variant="outline" onClick={load} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</Button></div></header><section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[["Total", metrics?.total || 0], ["Unread", metrics?.unread || 0], ["Last 24 hours", metrics?.last_24_hours || 0], ["Failed deliveries", metrics?.failed_deliveries || 0]].map(([label, value]) => <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm font-bold text-slate-500">{label}</p><p className="mt-3 text-2xl font-black">{value}</p></div>)}</section><section className="mt-6 grid gap-5 lg:grid-cols-[1.3fr_.7fr]"><div className="rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-5"><h2 className="font-black">Delivery history</h2><p className="mt-1 text-sm text-slate-500">Read-only operational notification log.</p></div><div className="divide-y divide-slate-100">{items.map((item) => <div key={item.id} className="p-5"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold">{item.title}</p><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-black">{item.priority}</span></div><p className="mt-1 text-sm text-slate-600">{item.message}</p><p className="mt-3 text-xs text-slate-500">+91 {item.mobile} · {new Date(item.created_at).toLocaleString("en-IN")} · {item.delivery_count} delivery record(s){item.failed_count ? ` · ${item.failed_count} failed` : ""}</p></div>)}{!loading && !items.length && <p className="p-10 text-center text-sm text-slate-500">No notifications have been created yet.</p>}</div></div><form onSubmit={send} className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-2"><Bell size={18} className="text-emerald-700" /><h2 className="font-black">Broadcast message</h2></div><p className="mt-2 text-sm text-slate-500">Creates in-app notifications for verified users. Push delivery is disabled until Expo setup is complete.</p><label className="mt-5 block text-sm font-bold">Title<Input className="mt-2" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} /></label><label className="mt-4 block text-sm font-bold">Message<textarea className="mt-2 min-h-28 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm" value={message} maxLength={500} onChange={(event) => setMessage(event.target.value)} /></label><Button className="mt-5 w-full bg-emerald-600 hover:bg-emerald-700"><Send size={16} /> Send in-app broadcast</Button></form></section></div></main>;
}
