"use client";

import { ChangeEvent, useCallback, useEffect, useState } from "react";
import { CirclePlay, FileVideo, Plus, RefreshCw, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ApiRequest } from "@/services/api-client";
import { completeTutorialVideoUpload, createTutorialVideoUpload, listTutorials, saveTutorial, type Tutorial } from "./tutorial.api";

const blankTutorial = (): Tutorial => ({ key: "", title: "", description: "", icon: "play-circle-outline", accent: "#00A971", background: "#ECFDF5", displayOrder: 10, isPublished: false, hasVideo: false });
const keyPattern = /^[a-z0-9][a-z0-9-]{0,79}$/;

export function TutorialsPage({ request }: { request: ApiRequest }) {
  const [tutorials, setTutorials] = useState<Tutorial[]>([]);
  const [draft, setDraft] = useState<Tutorial | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listTutorials(request);
      setTutorials(data.tutorials || []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load tutorials");
    } finally { setLoading(false); }
  }, [request]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const update = <K extends keyof Tutorial>(key: K, value: Tutorial[K]) => setDraft((current) => current ? { ...current, [key]: value } : current);
  const save = async () => {
    if (!draft) return;
    if (!keyPattern.test(draft.key)) return toast.error("Key must use lowercase letters, numbers, and hyphens only");
    setSaving(true);
    try {
      const data = await saveTutorial(request, draft);
      setTutorials((current) => [...current.filter((item) => item.key !== data.tutorial.key), data.tutorial].sort((a, b) => a.displayOrder - b.displayOrder));
      setDraft(data.tutorial);
      toast.success("Tutorial saved");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save tutorial"); }
    finally { setSaving(false); }
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !draft) return;
    if (!draft.id) return toast.error("Save the tutorial details before uploading its video");
    if (file.type !== "video/mp4" || !file.name.toLowerCase().endsWith(".mp4")) return toast.error("Only MP4 videos are allowed");
    if (file.size > 500 * 1024 * 1024) return toast.error("Video must be 500 MB or smaller");
    setUploading(true);
    try {
      const { upload: target } = await createTutorialVideoUpload(request, draft.key, file);
      const put = await fetch(target.uploadUrl, { method: "PUT", headers: { "Content-Type": target.contentType }, body: file });
      if (!put.ok) throw new Error("Secure storage upload failed");
      const data = await completeTutorialVideoUpload(request, draft.key, target);
      setDraft(data.tutorial);
      setTutorials((current) => current.map((item) => item.key === data.tutorial.key ? data.tutorial : item));
      toast.success("Tutorial video published to secure storage");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not upload video"); }
    finally { setUploading(false); }
  };

  return <div className="space-y-6">
    <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end"><div><p className="text-xs font-black uppercase tracking-[.16em] text-emerald-600">Content management</p><h1 className="mt-2 text-3xl font-black tracking-tight">Tutorial videos</h1><p className="mt-2 text-sm text-slate-500">Publish private MP4 tutorial videos that users play inside MarketPe.</p></div><div className="flex gap-2"><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</Button><Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => setDraft(blankTutorial())}><Plus size={16} /> New tutorial</Button></div></header>
    <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950"><b>Secure media:</b> MP4 files upload directly to private storage using a short-lived URL. MarketPe receives a separate short-lived playback URL only when a signed-in user presses Play.</div>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_440px]">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-100 p-5"><h2 className="font-extrabold">Tutorial library</h2></div>{loading ? <p className="p-8 text-sm text-slate-500">Loading tutorials…</p> : <div className="divide-y divide-slate-100">{tutorials.map((item) => <button type="button" key={item.key} onClick={() => setDraft(item)} className={`flex w-full items-center gap-4 p-5 text-left hover:bg-slate-50 ${draft?.key === item.key ? "bg-emerald-50/60" : ""}`}><span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ color: item.accent, background: item.background }}><CirclePlay size={21} /></span><span className="min-w-0 flex-1"><span className="block truncate font-extrabold text-slate-900">{item.title}</span><span className="mt-1 block text-xs text-slate-500">#{item.displayOrder} · {item.isPublished ? "Published" : "Draft"} · {item.hasVideo ? "Video ready" : "No video"}</span></span><FileVideo size={18} className={item.hasVideo ? "text-emerald-600" : "text-slate-300"} /></button>)}{tutorials.length === 0 && <p className="p-8 text-sm text-slate-500">No tutorials created yet.</p>}</div>}</section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">{!draft ? <p className="py-16 text-center text-sm text-slate-500">Choose a tutorial or create a new one.</p> : <div className="space-y-4"><div><h2 className="font-extrabold">{draft.id ? "Edit tutorial" : "New tutorial"}</h2><p className="mt-1 text-xs text-slate-500">Only published tutorials appear in the app.</p></div><label className="block text-xs font-bold text-slate-700">Key<Input className="mt-1" value={draft.key} disabled={Boolean(draft.id)} placeholder="join-prediction" onChange={(e) => update("key", e.target.value.toLowerCase())} /></label><label className="block text-xs font-bold text-slate-700">Title<Input className="mt-1" value={draft.title} onChange={(e) => update("title", e.target.value)} /></label><label className="block text-xs font-bold text-slate-700">Description<textarea className="mt-1 min-h-24 w-full rounded-md border border-slate-200 p-3 text-sm" value={draft.description} onChange={(e) => update("description", e.target.value)} /></label><div className="grid grid-cols-2 gap-3"><label className="text-xs font-bold text-slate-700">Display order<Input className="mt-1" type="number" value={draft.displayOrder} onChange={(e) => update("displayOrder", Number(e.target.value))} /></label><label className="text-xs font-bold text-slate-700">Icon<Input className="mt-1" value={draft.icon} onChange={(e) => update("icon", e.target.value)} /></label></div><div className="grid grid-cols-2 gap-3"><label className="text-xs font-bold text-slate-700">Accent<Input className="mt-1" value={draft.accent} onChange={(e) => update("accent", e.target.value)} /></label><label className="text-xs font-bold text-slate-700">Background<Input className="mt-1" value={draft.background} onChange={(e) => update("background", e.target.value)} /></label></div><label className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm font-bold text-slate-700"><input type="checkbox" checked={draft.isPublished} onChange={(e) => update("isPublished", e.target.checked)} /> Published in app</label><Button className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? "Saving…" : "Save details"}</Button><div className="border-t border-slate-100 pt-4"><p className="text-sm font-extrabold text-slate-900">Tutorial video</p><p className="mt-1 text-xs text-slate-500">MP4 only, up to 500 MB. Save details first.</p><label className={`mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-sm font-bold ${draft.id ? "border-emerald-400 bg-emerald-50 text-emerald-800" : "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"}`}><Upload size={16} /> {uploading ? "Uploading…" : draft.hasVideo ? "Replace MP4 video" : "Upload MP4 video"}<input className="hidden" type="file" accept="video/mp4,.mp4" disabled={!draft.id || uploading} onChange={upload} /></label></div></div>}</section>
    </div>
  </div>;
}
