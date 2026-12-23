"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Activity, ChevronRight, ClipboardList, Gauge, LogOut, Plus, RefreshCw, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Toaster } from "@/components/ui/sonner";
import { loginAdmin } from "@/features/auth/auth.api";
import { createContest, listContestEntries, listContests, settleContest, updateContestStatus } from "@/features/contests/contest.api";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { createDemoPayout, listDemoPayouts, updateDemoPayout } from "@/features/payouts/payout.api";
import { listAdminUsers } from "@/features/users/user.api";
import { UsersPage } from "@/features/users/UsersPage";
import { WalletsPage } from "@/features/users/WalletsPage";
import { User360PreviewPage } from "@/features/users/User360PreviewPage";
import { AdminAccessPage } from "@/features/users/AdminAccessPage";
import { ContestDetailsPage } from "@/features/contests/ContestDetailsPage";
import { NotificationsPage } from "@/features/notifications/NotificationsPage";
import { DashboardOverviewPage } from "@/features/dashboard/DashboardOverviewPage";
import { BulkScheduleDialog } from "@/features/contests/BulkScheduleDialog";
import { ContestKanbanView } from "@/features/contests/ContestKanbanView";
import { TutorialsPage } from "@/features/tutorials/TutorialsPage";
import { ContestTableView } from "@/features/contests/ContestTableView";
import { PracticeContestManagement } from "@/features/contests/PracticeContestManagement";
import { useAdminSession } from "@/hooks/useAdminSession";
import { getAdminApiBase } from "@/lib/admin-api-config";
import { type AdminTab, useUrlTab } from "@/hooks/useUrlTab";
import { createApiClient } from "@/services/api-client";
import { contestStatuses as statuses, nextContestStatus as nextStatus, type AdminUser, type Contest, type ContestDraft, type DemoPayout, type StaticPageKey, type WinnerEntry } from "@/types/admin";

const nowInput = (hours: number) => new Date(Date.now() + hours * 3600000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
// datetime-local values have no timezone. Convert the administrator's browser-local
// selection into an absolute UTC instant before the API receives it.
const toUtcIso = (value: string) => new Date(value).toISOString();
const ADMIN_API_BASE = getAdminApiBase();

export default function Home() {
  const { mounted, apiBase, authenticated, csrfToken, beginSession, endSession, refreshSession } = useAdminSession(ADMIN_API_BASE);
  const { activePage, contestId, userId, navigateTo, openContest, closeContest, openUser, closeUser } = useUrlTab();
  const [mobile, setMobile] = useState(""); const [password, setPassword] = useState("");
  const [filter, setFilter] = useState("ALL"); const [contestView, setContestView] = useState<"table" | "kanban">("table"); const [contests, setContests] = useState<Contest[]>([]); const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false); const [bulkScheduleOpen, setBulkScheduleOpen] = useState(false); const [settling, setSettling] = useState<Contest | null>(null); const [closingValue, setClosingValue] = useState("");
  const [payouts, setPayouts] = useState<DemoPayout[]>([]); const [payoutLoading, setPayoutLoading] = useState(false); const [payoutContest, setPayoutContest] = useState<Contest | null>(null); const [winners, setWinners] = useState<WinnerEntry[]>([]); const [payoutAmount, setPayoutAmount] = useState("");
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]); const [usersLoading, setUsersLoading] = useState(false); const [userSearch, setUserSearch] = useState(""); const usersRequestId = useRef(0);
  const [form, setForm] = useState<ContestDraft>({ publicId: "", title: "", question: "", instrumentCode: "NIFTY50", entryCredits: "50", prizePoolCredits: "1000", playerCapacity: "100", lifecycleMode: "SCHEDULED", contestType: "CUSTOM", opensAt: nowInput(2), liveAt: nowInput(4), closesAt: nowInput(6), settlementSource: "Demo market reference" });

  const request = useMemo(() => createApiClient(apiBase, csrfToken, refreshSession).request, [apiBase, csrfToken, refreshSession]);
  const load = async (options: unknown = {}) => { const quiet = Boolean(typeof options === "object" && options !== null && "quiet" in options && options.quiet); if (!authenticated) return; if (!quiet) setLoading(true); try { const data = await listContests(request, filter); setContests(data.contests || []); } catch (e) { if (!quiet) toast.error(e instanceof Error ? e.message : "Could not load contests"); } finally { if (!quiet) setLoading(false); } };
  const loadPayouts = async () => { if (!authenticated) return; setPayoutLoading(true); try { const data = await listDemoPayouts(request); setPayouts(data.payouts || []); } catch (e) { toast.error(e instanceof Error ? e.message : "Could not load demo payout queue"); } finally { setPayoutLoading(false); } };
  const loadUsers = async (query = userSearch) => { if (!authenticated) return; const requestId = ++usersRequestId.current; setUsersLoading(true); try { const data = await listAdminUsers(request, query); if (requestId === usersRequestId.current) setAdminUsers(data.users || []); } catch (e) { if (requestId === usersRequestId.current) toast.error(e instanceof Error ? e.message : "Could not load users"); } finally { if (requestId === usersRequestId.current) setUsersLoading(false); } };
  useEffect(() => { if (!mounted) return; const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [authenticated, filter, mounted]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mounted || !authenticated || activePage !== "contests") return;
    const refreshIfVisible = () => { if (!document.hidden) void load({ quiet: true }); };
    const timer = window.setInterval(refreshIfVisible, 15_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refreshIfVisible); };
  }, [mounted, authenticated, activePage, filter, request]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mounted || !authenticated) return;
    let active = true;
    listDemoPayouts(request)
      .then((data) => { if (active) setPayouts(data.payouts || []); })
      .catch((error: unknown) => { if (active) toast.error(error instanceof Error ? error.message : "Could not load demo payout queue"); })
      .finally(() => { if (active) setPayoutLoading(false); });
    return () => { active = false; };
  }, [authenticated, mounted, request]);
  useEffect(() => { if (!mounted || !authenticated || (activePage !== "users" && !userId)) return; const timer = window.setTimeout(() => { void loadUsers(); }, userSearch.trim().length >= 2 ? 300 : 0); return () => window.clearTimeout(timer); }, [authenticated, mounted, activePage, userId, userSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = async (event: FormEvent) => { event.preventDefault(); try { const data = await loginAdmin(request, mobile, password); beginSession(data); toast.success(`Admin session started${data.administrator?.role ? `: ${data.administrator.role}` : ""}`); } catch (e) { toast.error(e instanceof Error ? e.message : "Administrator sign-in failed"); } };
  const create = async (event: FormEvent) => { event.preventDefault(); try { await createContest(request, { ...form, currency: "DEMO_USDT", opensAt: toUtcIso(form.opensAt), liveAt: toUtcIso(form.liveAt), closesAt: toUtcIso(form.closesAt), entryCredits: Number(form.entryCredits), prizePoolCredits: Number(form.prizePoolCredits), playerCapacity: Number(form.playerCapacity), status: form.lifecycleMode === "SCHEDULED" ? "SOON" : "DRAFT" }); setCreateOpen(false); toast.success(form.lifecycleMode === "SCHEDULED" ? "Scheduled contest published for automatic lifecycle" : "Draft contest created"); load(); } catch (e) { toast.error(e instanceof Error ? e.message : "Could not create contest"); } };
  const advance = async (contest: Contest) => { const status = nextStatus[contest.status]; if (!status) return; try { await updateContestStatus(request, contest.public_id, status); toast.success(`${contest.title} is now ${status}`); load(); } catch (e) { toast.error(e instanceof Error ? e.message : "Status update failed"); } };
  const settle = async (event: FormEvent) => { event.preventDefault(); if (!settling) return; try { const data = await settleContest(request, settling.public_id, Number(closingValue)); toast.success(`Settlement complete: ${data.contest.winnerCount} winner(s)`); setSettling(null); setClosingValue(""); load(); } catch (e) { toast.error(e instanceof Error ? e.message : "Settlement failed"); } };
  const openPayout = async (contest: Contest) => { try { const data = await listContestEntries(request, contest.public_id); setWinners((data.entries || []).filter((entry: WinnerEntry) => entry.status === "WON")); setPayoutContest(contest); } catch (e) { toast.error(e instanceof Error ? e.message : "Could not load contest winners"); } };
  const createPayout = async (entryId: string) => { if (!payoutContest) return; try { await createDemoPayout(request, payoutContest.public_id, entryId, Number(payoutAmount)); toast.success("Test payout added to review queue"); setPayoutContest(null); setPayoutAmount(""); loadPayouts(); } catch (e) { toast.error(e instanceof Error ? e.message : "Could not create test payout"); } };
  const changePayout = async (payout: DemoPayout, action: "approve" | "complete" | "reject") => { try { if (action === "reject" && !window.confirm("Reject this review-only test payout? No real USDT can be sent by this flow.")) return; await updateDemoPayout(request, payout.id, action); toast.success(action === "approve" ? "Test payout approved" : action === "complete" ? "Test payout marked completed" : "Test payout rejected"); loadPayouts(); } catch (e) { toast.error(e instanceof Error ? e.message : "Payout action failed"); } };
  const stats = useMemo(() => ({ open: contests.filter((c) => c.status === "OPEN").length, live: contests.filter((c) => c.status === "LIVE").length, entries: contests.reduce((n, c) => n + Number(c.player_count), 0), pool: contests.reduce((n, c) => n + Number(c.prize_pool_credits), 0) }), [contests]);

  if (!mounted) return <div className="min-h-screen bg-[#071d1a]" />;
  if (!authenticated) return <LoginScreen mobile={mobile} setMobile={setMobile} password={password} setPassword={setPassword} onLogin={login} />;
 if (activePage === "practiceContests") return <PracticeContestWorkspace onNavigate={navigateTo} onSignOut={() => { void endSession(); }}><PracticeContestManagement request={request} apiBase={apiBase} /></PracticeContestWorkspace>;
  if (contestId) return <ContestDetailsPage publicId={contestId} request={request} onBack={closeContest} />;
  if (userId) return <User360PreviewPage user={adminUsers.find((user) => user.id === userId)} request={request} onBack={closeUser} />;
  if (activePage === "notifications") return <NotificationsPage request={request} onBack={() => navigateTo("contests")} />;
  if (activePage !== "contests") return <StaticAdminWorkspace activePage={activePage} onNavigate={navigateTo} onSignOut={() => { void endSession(); }} request={request} users={adminUsers} usersLoading={usersLoading} userSearch={userSearch} setUserSearch={setUserSearch} onRefreshUsers={loadUsers} onViewUser={openUser} />;
  return <main className="min-h-screen bg-[#f3f7f5] text-slate-950"><Toaster richColors position="top-right" /><div className="grid min-h-screen lg:grid-cols-[248px_1fr]"><aside className="border-b border-emerald-950/20 bg-[#071d1a] px-5 py-6 text-emerald-50 lg:border-b-0 lg:border-r"><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-emerald-400 text-[#071d1a]"><Activity size={21} /></div><div><p className="text-lg font-black">MarketPe</p><p className="text-xs text-emerald-100/60">Admin Console</p></div></div><nav className="mt-9 space-y-2"><Nav icon={<Gauge size={18} />} label="Dashboard" onClick={() => navigateTo("dashboard")} /><Nav active icon={<ClipboardList size={18} />} label="Contest operations" onClick={() => navigateTo("contests")} /><PreviewNavGroups activePage="contests" onNavigate={navigateTo} /></nav><div className="mt-8 rounded-xl border border-emerald-300/15 bg-emerald-400/5 p-4 text-sm leading-5 text-emerald-100/75"><b className="text-emerald-200">Demo environment</b><br />Virtual credits only. No USDT or real-money action is enabled.</div><Button variant="ghost" className="mt-8 w-full justify-start text-emerald-100 hover:bg-emerald-50/10 hover:text-white" onClick={endSession}><LogOut size={17} /> Sign out</Button></aside><section className="min-w-0 p-5 md:p-8 lg:p-10"><header className="flex flex-col justify-between gap-5 border-b border-slate-200 pb-7 sm:flex-row sm:items-end"><div><p className="text-sm font-bold uppercase tracking-[.16em] text-emerald-700">Operations / contests</p><h1 className="mt-2 text-3xl font-black tracking-tight">Contest control room</h1><p className="mt-2 text-base text-slate-600">Create, launch, close, and settle virtual-credit prediction contests with real-time stock feeds.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setBulkScheduleOpen(true)}>Schedule multiple</Button><Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => setCreateOpen(true)}><Plus size={18} /> Create contest</Button></div></header><div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Open contests" value={stats.open} icon={<ClipboardList />} /><Metric label="Live contests" value={stats.live} icon={<Activity />} /><Metric label="Entries shown" value={stats.entries.toLocaleString("en-IN")} icon={<Users />} /><Metric label="Demo prize pool" value={`${stats.pool.toLocaleString("en-IN")} cr`} icon={<Trophy />} /></div><section className="mt-8 rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-4 border-b border-slate-100 p-5 md:flex-row md:items-center md:justify-between"><div><h2 className="text-lg font-extrabold">Contests</h2><p className="mt-1 text-sm text-slate-500">Only valid lifecycle transitions are available.</p></div><div className="flex flex-wrap items-center gap-2"><div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1"><button type="button" onClick={() => setContestView("table")} className={`rounded-md px-3 py-1.5 text-xs font-black ${contestView === "table" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}>Table</button><button type="button" onClick={() => setContestView("kanban")} className={`rounded-md px-3 py-1.5 text-xs font-black ${contestView === "kanban" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}>Kanban</button></div><Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} size={16} /> Refresh</Button></div></div><div className="flex gap-2 overflow-auto border-b border-slate-100 px-5 py-3">{statuses.map((status) => <button key={status} onClick={() => setFilter(status)} className={`rounded-full px-3 py-1.5 text-sm font-bold ${filter === status ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-emerald-50"}`}>{status}</button>)}</div>{contestView === "table" ? <ContestTableView contests={contests} loading={loading} onViewDetails={openContest} onAdvance={advance} onSettle={setSettling} /> : <ContestKanbanView contests={contests} onViewDetails={openContest} onAdvance={advance} onSettle={setSettling} />}</section><section className="mt-8 rounded-2xl border border-amber-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-amber-100 p-5"><div><h2 className="text-lg font-extrabold">Demo test payout queue</h2><p className="mt-1 text-sm text-slate-500">Review-only records. No USDT, blockchain transaction, or ledger credit is created.</p></div><Button variant="outline" onClick={loadPayouts} disabled={payoutLoading}><RefreshCw className={payoutLoading ? "animate-spin" : ""} size={16} /> Refresh</Button></div><Table><TableHeader><TableRow><TableHead>Contest / user</TableHead><TableHead>Demo amount</TableHead><TableHead>Destination</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>{payouts.map((payout) => <TableRow key={payout.id}><TableCell><p className="font-bold">{payout.title}</p><p className="text-xs text-slate-500">{payout.mobile}</p></TableCell><TableCell>{payout.amount_usdt} Demo USDT</TableCell><TableCell className="font-mono text-xs">{payout.wallet_address}</TableCell><TableCell><Status status={payout.status} /></TableCell><TableCell className="text-right">{payout.status === "PENDING_REVIEW" ? <div className="flex justify-end gap-2"><Button size="sm" onClick={() => changePayout(payout, "approve")}>Approve test</Button><Button size="sm" variant="outline" onClick={() => changePayout(payout, "reject")}>Reject</Button></div> : payout.status === "APPROVED" ? <div className="flex justify-end gap-2"><Button size="sm" onClick={() => changePayout(payout, "complete")}>Mark complete</Button><Button size="sm" variant="outline" onClick={() => changePayout(payout, "reject")}>Reject</Button></div> : <span className="text-xs font-bold text-slate-400">{payout.simulated_tx_hash ? "Simulated" : "No action"}</span>}</TableCell></TableRow>)}{!payoutLoading && payouts.length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-slate-500">No demo payouts yet.</TableCell></TableRow>}</TableBody></Table></section></section></div><CreateDialog open={createOpen} onOpenChange={setCreateOpen} form={form} setForm={setForm} onSubmit={create} apiBase={apiBase} /><BulkScheduleDialog open={bulkScheduleOpen} onOpenChange={setBulkScheduleOpen} request={request} apiBase={apiBase} onCreated={() => void load()} /><SettleDialog contest={settling} onOpenChange={(open) => !open && setSettling(null)} closingValue={closingValue} setClosingValue={setClosingValue} onSubmit={settle} /><PayoutDialog contest={payoutContest} winners={winners} amount={payoutAmount} setAmount={setPayoutAmount} onCreate={createPayout} /></main>;
}

const staticPages: Record<StaticPageKey, { label: string; eyebrow: string; title: string; description: string }> = {
  dashboard: { label: "Dashboard", eyebrow: "Overview", title: "Dashboard Overview", description: "Live operational view - deposits, withdrawals, risk & infrastructure" },
  deposits: { label: "Live Deposits", eyebrow: "Deposits & transactions", title: "Deposit Operations", description: "Live queue - pending - verified - rejected - search" },
  verification: { label: "Pending Deposits", eyebrow: "Deposits & transactions", title: "Deposit Verification", description: "Forensic transaction view - final decision before wallet credit" },
  contracts: { label: "USDT Contracts", eyebrow: "System & settings", title: "USDT Contract Management", description: "Server-controlled whitelist - no user override" },
  rejected: { label: "Rejected Deposits", eyebrow: "Deposits & transactions", title: "Rejected & Suspicious Deposits", description: "Fraud queue - fake contracts - wrong networks - blacklisted addresses" },
  risks: { label: "Risk Alerts", eyebrow: "Risk & compliance", title: "Risk & Compliance Center", description: "AML screening - address risk - velocity anomalies - case management" },
  users: { label: "Users", eyebrow: "Users & KYC", title: "Users & Aadhaar KYC", description: "User lifecycle - KYC status - wallet linkage - account actions" },
  wallets: { label: "Wallets", eyebrow: "Users & KYC", title: "Wallet Management", description: "Custodial wallet directory - balances - network addresses - freeze controls" },
  withdrawals: { label: "Withdrawal Requests", eyebrow: "Withdrawals", title: "Withdrawal Control Center", description: "Requests - destination checks - risk review - release history" },
  transactions: { label: "All Transactions", eyebrow: "Deposits & transactions", title: "Transaction Explorer & TxID Search", description: "Search every deposit, withdrawal and verification decision" },
  health: { label: "Network & API Health", eyebrow: "System & settings", title: "Network & API Health", description: "Fail-closed monitoring for nodes, indexers and risk services" },
  settings: { label: "Settings", eyebrow: "System & settings", title: "Settings, Roles & Audit Logs", description: "Security configuration - approvals - complete administrative history" },
  notifications: { label: "Notifications", eyebrow: "Operations", title: "Notification Center", description: "In-app delivery history and controlled broadcast messages" },
  adminAccess: { label: "Admin access", eyebrow: "System & settings", title: "Admin access", description: "Grant, change, or revoke Admin Console access for verified MarketPe users" },
  tutorials: { label: "Tutorial videos", eyebrow: "Content management", title: "Tutorial videos", description: "Private in-app tutorial video management" },
};

function PreviewNavGroups({ activePage, onNavigate }: { activePage: StaticPageKey | "contests" | "practiceContests"; onNavigate: (page: AdminTab) => void }) {
  const groups: { heading: string; links: { key: StaticPageKey | "practiceContests"; label: string }[] }[] = [
    { heading: "Contest modes", links: [{ key: "practiceContests", label: "Practice contests · Demo USDT" }] },
    { heading: "Deposits & transactions", links: [{ key: "deposits", label: "Live Deposits" }, { key: "verification", label: "Pending Deposits" }, { key: "rejected", label: "Rejected Deposits" }, { key: "transactions", label: "All Transactions" }] },
    { heading: "Withdrawals", links: [{ key: "withdrawals", label: "Withdrawal Requests" }] },
    { heading: "Users & KYC", links: [{ key: "users", label: "Users" }, { key: "wallets", label: "Wallets" }] },
    { heading: "Risk & compliance", links: [{ key: "risks", label: "Risk Alerts" }] },
    { heading: "System & settings", links: [{ key: "notifications", label: "Notifications" }, { key: "tutorials", label: "Tutorial videos" }, { key: "adminAccess", label: "Admin access" }, { key: "contracts", label: "USDT Contracts" }, { key: "health", label: "Network & API Health" }, { key: "settings", label: "Settings" }] },
  ];
  return <div className="mt-2 space-y-1">{groups.map((group) => <details key={group.heading} open={activePage === "practiceContests" && group.links.some((link) => link.key === activePage) ? true : undefined} className="group rounded-xl"><summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-black uppercase tracking-wide text-emerald-100/60 hover:bg-emerald-50/10"><span>{group.heading}</span><ChevronRight size={14} className="transition-transform group-open:rotate-90" /></summary><div className="space-y-1 pb-1">{group.links.map((link) => <button key={link.key} type="button" onClick={() => onNavigate(link.key)} className={`block w-full rounded-lg px-4 py-2 text-left text-sm font-bold transition ${activePage === link.key ? "bg-emerald-400 text-[#06201b]" : "text-emerald-100/70 hover:bg-emerald-50/10 hover:text-white"}`}>{link.label}</button>)}</div></details>)}</div>;
}

function AdminNavigationSidebar({ activePage, onNavigate, onSignOut }: { activePage: "dashboard" | "practiceContests"; onNavigate: (page: AdminTab) => void; onSignOut: () => void }) {
  return <aside className="border-b border-emerald-950/20 bg-[#071d1a] px-5 py-6 text-emerald-50 lg:border-b-0 lg:border-r"><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-emerald-400 text-[#071d1a]"><Activity size={21} /></div><div><p className="text-lg font-black">MarketPe</p><p className="text-xs text-emerald-100/60">Admin Console</p></div></div><nav className="mt-9 space-y-2"><Nav active={activePage === "dashboard"} icon={<Gauge size={18} />} label="Dashboard" onClick={() => onNavigate("dashboard")} /><Nav icon={<ClipboardList size={18} />} label="Contest operations" onClick={() => onNavigate("contests")} /><PreviewNavGroups activePage={activePage} onNavigate={onNavigate} /></nav><div className="mt-8 rounded-xl border border-emerald-300/15 bg-emerald-400/5 p-4 text-sm leading-5 text-emerald-100/75"><b className="text-emerald-200">Staging environment</b><br />Operational data uses Demo USDT only. No real-money action is enabled.</div><Button variant="ghost" className="mt-8 w-full justify-start text-emerald-100 hover:bg-emerald-50/10 hover:text-white" onClick={onSignOut}><LogOut size={17} /> Sign out</Button></aside>;
}

function PracticeContestWorkspace({ children, onNavigate, onSignOut }: { children: ReactNode; onNavigate: (page: AdminTab) => void; onSignOut: () => void }) {
  return (
    <div className="min-h-screen bg-[#f3f7f5] text-slate-950">
      <div className="grid min-h-screen lg:grid-cols-[248px_minmax(0,1fr)]">
        <div className="bg-[#071d1a] lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
          <AdminNavigationSidebar activePage="practiceContests" onNavigate={onNavigate} onSignOut={onSignOut} />
        </div>
        <section className="min-w-0">
          <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-5 py-4 md:px-8">
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <button type="button" className="text-slate-500 hover:text-emerald-700" onClick={() => onNavigate("dashboard")}>Dashboard</button>
              <ChevronRight size={14} className="text-slate-400" />
              <button type="button" className="text-slate-500 hover:text-emerald-700" onClick={() => onNavigate("contests")}>Contest operations</button>
              <ChevronRight size={14} className="text-slate-400" />
              <span aria-current="page" className="font-bold text-emerald-700">Practice contests</span>
            </nav>
          </header>
          {children}
        </section>
      </div>
    </div>
  );
}

function StaticAdminWorkspace({ activePage, onNavigate, onSignOut, request, users, usersLoading, userSearch, setUserSearch, onRefreshUsers, onViewUser }: { activePage: StaticPageKey; onNavigate: (page: AdminTab) => void; onSignOut: () => void; request: ReturnType<typeof createApiClient>["request"]; users: AdminUser[]; usersLoading: boolean; userSearch: string; setUserSearch: (value: string) => void; onRefreshUsers: () => void; onViewUser: (userId: string) => void }) {
  if (activePage === "tutorials") return <main className="min-h-screen bg-[#f3f7f5] text-slate-950"><div className="grid min-h-screen lg:grid-cols-[248px_1fr]"><aside className="border-b border-emerald-950/20 bg-[#071d1a] px-5 py-6 text-emerald-50 lg:border-b-0 lg:border-r"><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-emerald-400 text-[#071d1a]"><Activity size={21} /></div><div><p className="text-lg font-black">MarketPe</p><p className="text-xs text-emerald-100/60">Admin Console</p></div></div><nav className="mt-9 space-y-2"><Nav icon={<Gauge size={18} />} label="Dashboard" onClick={() => onNavigate("dashboard")} /><Nav icon={<ClipboardList size={18} />} label="Contest operations" onClick={() => onNavigate("contests")} /><PreviewNavGroups activePage="tutorials" onNavigate={onNavigate} /></nav><Button variant="ghost" className="mt-8 w-full justify-start text-emerald-100 hover:bg-emerald-50/10 hover:text-white" onClick={onSignOut}><LogOut size={17} /> Sign out</Button></aside><section className="min-w-0 p-5 md:p-8 lg:p-10"><TutorialsPage request={request} /></section></div></main>;
  if (activePage === "wallets") return <WalletDirectoryWorkspace onNavigate={onNavigate} onSignOut={onSignOut} request={request} />;
  if (activePage === "dashboard") return <main className="min-h-screen bg-[#f3f7f5] text-slate-950"><div className="grid min-h-screen lg:grid-cols-[248px_1fr]"><AdminNavigationSidebar activePage="dashboard" onNavigate={onNavigate} onSignOut={onSignOut} /><section className="min-w-0 p-5 md:p-8 lg:p-10"><DashboardOverviewPage request={request} onNavigate={onNavigate} /></section></div></main>;
  const page = staticPages[activePage];
  return <main className="min-h-screen bg-[#f3f7f5] text-slate-950"><div className="grid min-h-screen lg:grid-cols-[248px_1fr]"><aside className="border-b border-emerald-950/20 bg-[#071d1a] px-5 py-6 text-emerald-50 lg:border-b-0 lg:border-r"><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-emerald-400 text-[#071d1a]"><Activity size={21} /></div><div><p className="text-lg font-black">MarketPe</p><p className="text-xs text-emerald-100/60">Admin Console</p></div></div><nav className="mt-9 space-y-2"><Nav icon={<Gauge size={18} />} label="Dashboard" onClick={() => onNavigate("dashboard")} /><Nav icon={<ClipboardList size={18} />} label="Contest operations" onClick={() => onNavigate("contests")} /><PreviewNavGroups activePage={activePage} onNavigate={onNavigate} /></nav><div className="mt-8 rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-sm leading-5 text-amber-50/80"><b className="text-amber-200">{activePage === "adminAccess" ? "Access control" : "Static preview"}</b><br />{activePage === "adminAccess" ? "Only Super Admins can grant or remove console roles." : "Sample data only. No payment, wallet, KYC, or compliance action is available."}</div><Button variant="ghost" className="mt-8 w-full justify-start text-emerald-100 hover:bg-emerald-50/10 hover:text-white" onClick={onSignOut}><LogOut size={17} /> Sign out</Button></aside><section className="min-w-0 p-5 md:p-8 lg:p-10">{activePage === "adminAccess" ? <AdminAccessPage request={request} /> : <><header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-7 sm:flex-row sm:items-start"><div><p className="text-xs font-black uppercase tracking-[.16em] text-emerald-600">{page.eyebrow}</p><h1 className="mt-2 text-3xl font-black tracking-tight">{page.title}</h1><p className="mt-2 text-sm text-slate-500">{page.description}</p></div><div className="flex gap-3"><Button variant="outline" className="bg-white">All Networks</Button><Button variant="outline" className="bg-white">Admin</Button></div></header><div className="mt-5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"><b>{activePage === "users" ? "Live admin data:" : "Static design preview:"}</b> {activePage === "users" ? "Directory data is live; User 360° details use preview data until Phase 2 APIs are connected." : "This PDF-based page has no API calls and no live operational controls yet."}</div><StaticPageContent page={activePage} users={users} usersLoading={usersLoading} userSearch={userSearch} setUserSearch={setUserSearch} onRefreshUsers={onRefreshUsers} onViewUser={onViewUser} /></>}</section></div></main>;
}

function WalletDirectoryWorkspace({ onNavigate, onSignOut, request }: { onNavigate: (page: AdminTab) => void; onSignOut: () => void; request: ReturnType<typeof createApiClient>["request"] }) {
  return <main className="min-h-screen bg-[#f3f7f5] text-slate-950"><div className="grid min-h-screen lg:grid-cols-[248px_1fr]"><aside className="border-b border-emerald-950/20 bg-[#071d1a] px-5 py-6 text-emerald-50 lg:border-b-0 lg:border-r"><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-emerald-400 text-[#071d1a]"><Activity size={21} /></div><div><p className="text-lg font-black">MarketPe</p><p className="text-xs text-emerald-100/60">Admin Console</p></div></div><nav className="mt-9 space-y-2"><Nav icon={<Gauge size={18} />} label="Dashboard" onClick={() => onNavigate("dashboard")} /><Nav icon={<ClipboardList size={18} />} label="Contest operations" onClick={() => onNavigate("contests")} /><PreviewNavGroups activePage="wallets" onNavigate={onNavigate} /></nav><div className="mt-8 rounded-xl border border-emerald-300/15 bg-emerald-400/5 p-4 text-sm leading-5 text-emerald-100/75"><b className="text-emerald-200">Read-only wallet data</b><br />No wallet transfer, freeze, or balance-edit operation is enabled.</div><Button variant="ghost" className="mt-8 w-full justify-start text-emerald-100 hover:bg-emerald-50/10 hover:text-white" onClick={onSignOut}><LogOut size={17} /> Sign out</Button></aside><section className="min-w-0 p-5 md:p-8 lg:p-10"><header className="border-b border-slate-200 pb-7"><p className="text-xs font-black uppercase tracking-[.16em] text-emerald-600">Users & KYC</p><h1 className="mt-2 text-3xl font-black tracking-tight">Wallet Management</h1><p className="mt-2 text-sm text-slate-500">Linked wallet directory and internal balance views.</p></header><div className="mt-5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"><b>Live admin data:</b> Linked wallets, Demo USDT balances, and existing provider-ledger balances are displayed separately.</div><WalletsPage request={request} /></section></div></main>;
}

function PreviewMetric({ label, value, detail, tone = "emerald" }: { label: string; value: string; detail: string; tone?: "emerald" | "amber" | "rose" | "sky" }) {
  const toneClass = { emerald: "text-emerald-600", amber: "text-amber-600", rose: "text-rose-600", sky: "text-sky-600" }[tone];
  return <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-black uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 text-2xl font-black">{value}</p><p className={`mt-1 text-xs font-bold ${toneClass}`}>{detail}</p></div>;
}

function PreviewTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-slate-200 bg-slate-50"><tr>{headers.map((header) => <th key={header} className="px-4 py-3 text-[10px] font-black uppercase tracking-wide text-slate-500">{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={`${row[0]}-${index}`} className="border-b border-slate-100 last:border-0">{row.map((cell, cellIndex) => <td key={`${cell}-${cellIndex}`} className={`px-4 py-3 ${cell === "VERIFIED" || cell === "ACTIVE" || cell === "HEALTHY" || cell === "CONTRACT OK" ? "font-bold text-emerald-600" : cell === "REJECTED" || cell === "BLOCKED" || cell === "HIGH" || cell === "FAKE CONTRACT" ? "font-bold text-rose-600" : cell === "PENDING" || cell === "REVIEW" || cell === "MEDIUM" ? "font-bold text-amber-600" : "text-slate-700"}`}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

function StaticPageContent({ page, users = [], usersLoading = false, userSearch = "", setUserSearch, onRefreshUsers, onViewUser = () => {} }: { page: StaticPageKey; users?: AdminUser[]; usersLoading?: boolean; userSearch?: string; setUserSearch?: (value: string) => void; onRefreshUsers?: () => void; onViewUser?: (userId: string) => void }) {
  const depositRows = [["10:24", "MP24567", "Arjun Kumar", "TRC20", "a1b2...e5f6", "1,250", "12/20", "PENDING"], ["10:22", "MP24568", "Neha Sharma", "ERC20", "0x7f6...b2a1", "500", "20/20", "VERIFIED"], ["10:20", "MP24570", "Sanjay Verma", "TRC20", "0x2ab...c910", "10,000", "20/20", "REJECTED"], ["10:15", "MP24571", "Pooja Singh", "TRC20", "b6c7...f0a1", "750", "20/20", "VERIFIED"]];
  if (page === "dashboard") return <div className="mt-7 space-y-5"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><PreviewMetric label="Total deposits" value="285,760.42" detail="+18.45% / 7d" /><PreviewMetric label="Live deposits" value="12" detail="Last 5 min" tone="sky" /><PreviewMetric label="Pending deposits" value="23" detail="Awaiting confirmation" tone="amber" /><PreviewMetric label="Verified deposits" value="152" detail="Completed today" /><PreviewMetric label="Rejected deposits" value="9" detail="Unauthorized / fake" tone="rose" /></div><div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]"><section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Live USDT Deposits</h2><p className="mb-4 mt-1 text-xs text-slate-500">Server-observed blockchain transactions</p><PreviewTable headers={["Time", "User", "Net", "TxID", "Amount", "Conf.", "Status"]} rows={depositRows.map(([time, , user, net, txid, amount, conf, status]) => [time, user, net, txid, amount, conf, status])} /></section><div className="space-y-5"><section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">USDT Contract Whitelist</h2><p className="mt-1 text-xs text-slate-500">Exact contract match per network</p>{["TRC20 / TRON", "ERC20 / Ethereum", "BEP20 / BSC"].map((item) => <div key={item} className="mt-4 flex justify-between text-sm font-semibold"><span>{item}</span><span className="text-emerald-600">VERIFIED</span></div>)}</section><section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Risk Alerts</h2>{["High-risk address detected", "Sanctioned address attempt", "Fake token contract"].map((item) => <div key={item} className="mt-4 flex justify-between text-sm"><span>{item}</span><span className="font-bold text-rose-600">HIGH</span></div>)}</section></div></div></div>;
  if (page === "deposits") return <div className="mt-7"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><PreviewMetric label="Live" value="12" detail="Now" tone="sky" /><PreviewMetric label="Pending" value="23" detail="Today" tone="amber" /><PreviewMetric label="Verified" value="152" detail="Today" /><PreviewMetric label="Rejected" value="9" detail="Today" tone="rose" /></div><section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Deposit Queue</h2><p className="mb-4 mt-1 text-xs text-slate-500">All deposits remain pending until independent verification is complete.</p><PreviewTable headers={["Time", "User ID", "User", "Network", "TxID", "Amount", "Conf.", "Status"]} rows={depositRows} /><div className="mt-5 flex flex-wrap gap-3"><Button variant="outline">Network: All</Button><Button variant="outline">Status: All</Button><Button variant="outline">Date: Today</Button><Button variant="outline" disabled>Export CSV</Button></div></section></div>;
  if (page === "verification") return <div className="mt-7"><div className="grid gap-5 xl:grid-cols-[.7fr_1.3fr]"><section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Deposit #MP24567</h2><p className="mt-1 text-sm text-slate-500">Pending verification</p>{[["User", "Arjun Kumar"], ["User ID", "MP24567"], ["Network", "TRC20"], ["Amount", "$ 1,250.00"], ["TxID", "a1b2c3d4...e5f66"], ["Confirmations", "12 / 20"]].map(([a, b]) => <div key={a} className="mt-5 flex justify-between text-sm"><span className="font-bold uppercase text-slate-500">{a}</span><span>{b}</span></div>)}</section><section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Verification Pipeline</h2><p className="mt-1 text-xs text-slate-500">Automated checks - fail closed on uncertainty</p>{["Transaction detected", "Network = TRC20", "Official USDT contract", "Recipient address", "20 confirmations", "Risk / AML screen", "Approve / Reject", "Credit internal ledger"].map((step, index) => <div key={step} className="mt-5 flex items-center gap-4"><span className={`size-4 rounded-full ${index < 4 ? "bg-emerald-500" : index < 6 ? "bg-amber-500" : "bg-violet-500"}`} /><span className="text-sm font-semibold">{step}</span></div>)}</section></div><div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm"><b className="text-amber-700">DECISION RULE</b><span className="ml-8 font-semibold">Only verified on-chain assets may increase the available wallet balance.</span></div></div>;
  if (page === "contracts") return <div className="mt-7"><section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Approved USDT Contracts</h2><p className="mb-5 mt-1 text-sm text-slate-500">Use exact contract addresses per network. Token name and symbol alone are never trusted.</p><PreviewTable headers={["Network", "Chain", "Asset", "Official contract", "Status"]} rows={[["TRC20", "TRON", "USDT", "TR7NHqjeKQxGTCi8q8zY4pL8otSzgiLj6t", "ACTIVE"], ["ERC20", "Ethereum", "USDT", "0xdAC17F958D2ee523a2206206994597C13D831ec7", "ACTIVE"], ["BEP20", "BSC", "USDT", "0x55d398326f99059fF775485246999027B3197955", "ACTIVE"]]} /></section><div className="mt-5 grid gap-5 md:grid-cols-2"><PreviewBulletCard title="Contract Checks" items={["Exact contract match", "Network match", "Transfer event / decimals", "No user override"]} /><PreviewBulletCard title="Admin Controls" items={["Change request", "Two-person approval", "Version history", "Audit log"]} /></div></div>;
  if (page === "rejected") return <div className="mt-7"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><PreviewMetric label="Fake contract" value="4" detail="Open cases" tone="rose" /><PreviewMetric label="Wrong network" value="2" detail="Open cases" tone="rose" /><PreviewMetric label="Blacklisted" value="2" detail="Open cases" tone="rose" /><PreviewMetric label="Other" value="1" detail="Open cases" tone="amber" /></div><section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Rejection Queue</h2><p className="mb-4 mt-1 text-xs text-slate-500">Rejected or held deposits never increase available balance.</p><PreviewTable headers={["Time", "User ID", "User", "Network", "Amount", "Reason", "State"]} rows={[["10:20", "MP24570", "Sanjay Verma", "TRC20", "$ 10,000", "Fake USDT contract", "REJECTED"], ["10:12", "MP24572", "Deepak Singh", "ERC20", "$ 5,000", "Unauthorized token", "REJECTED"], ["10:08", "MP24571", "Vikram Patel", "BEP20", "$ 7,500", "Blacklisted address", "REJECTED"], ["09:54", "MP24573", "Ramesh Kumar", "TRC20", "$ 3,000", "Insufficient confirmations", "PENDING"]]} /></section></div>;
  if (page === "risks") return <div className="mt-7"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><PreviewMetric label="High risk" value="7" detail="Open cases" tone="rose" /><PreviewMetric label="AML review" value="14" detail="Open cases" tone="amber" /><PreviewMetric label="Blacklisted" value="3" detail="Open cases" tone="rose" /><PreviewMetric label="Cleared" value="98" detail="Open cases" /></div><section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Risk Alerts</h2><p className="mb-4 mt-1 text-xs text-slate-500">Prioritized by severity</p><PreviewTable headers={["Time", "Address / TxID", "Network", "Reason", "Severity"]} rows={[["10:24", "a1b2c3...e5f66", "TRC20", "High-risk address", "HIGH"], ["10:21", "0x7f6e...b2a1", "ERC20", "Sanctioned address", "HIGH"], ["10:17", "0x9a8b...3e4f", "BEP20", "Mixing service", "HIGH"], ["10:14", "b6c7d8...f0a1", "TRC20", "Velocity anomaly", "MEDIUM"]]} /></section></div>;
  if (page === "users") return <UsersPage users={users} loading={usersLoading} search={userSearch} onSearchChange={setUserSearch || (() => {})} onRefresh={() => onRefreshUsers?.()} onViewUser={onViewUser} />;
  // Retained temporarily as a reversible reference while the Users feature is verified locally.
  if (false && page === "users") {
    const verifiedKyc = users.filter((user) => user.kycStatus === "verified").length;
    const linkedWallets = users.filter((user) => Boolean(user.wallet)).length;
    const administrators = users.filter((user) => Boolean(user.adminRole)).length;
    const searchHint = userSearch.trim().length === 1 ? "Type at least 2 characters to search." : userSearch.trim().length >= 2 ? `Searching users for “${userSearch.trim()}”.` : "Search by name, mobile number, or linked wallet address.";
    return <div className="mt-7"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><PreviewMetric label="Registered users" value={String(users.length)} detail="Live directory" tone="sky" /><PreviewMetric label="KYC verified" value={String(verifiedKyc)} detail="Aadhaar verification complete" /><PreviewMetric label="Wallet linked" value={String(linkedWallets)} detail="TRC20 wallet link available" tone="sky" /><PreviewMetric label="Administrators" value={String(administrators)} detail="Role assigned" tone="amber" /></div><div className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-bold">User search</p><p className="mt-1 text-xs text-slate-500">{searchHint}</p></div><div className="flex flex-1 gap-2 sm:max-w-xl"><Input placeholder="Search name, mobile, or wallet address" value={userSearch} onChange={(event) => setUserSearch?.(event.target.value)} /><Button variant="outline" onClick={() => setUserSearch?.("")} disabled={!userSearch}>Clear</Button><Button variant="outline" onClick={onRefreshUsers} disabled={usersLoading}><RefreshCw size={16} className={usersLoading ? "animate-spin" : ""} /> Refresh</Button></div></div><section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between"><div><h2 className="font-black">User Directory</h2><p className="mt-1 text-xs text-slate-500">Live read-only data from the current Admin API session. Aadhaar numbers, OTPs, passwords, and balances are protected.</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700">{users.length} users</span></div><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-sm"><thead className="border-b border-slate-200 bg-slate-50"><tr>{["User ID", "Name", "Mobile", "Mobile OTP", "KYC", "Wallet", "Balance", "Status", "Joined"].map((header) => <th key={header} className="px-4 py-3 text-[10px] font-black uppercase tracking-wide text-slate-500">{header}</th>)}</tr></thead><tbody>{users.map((user) => <tr key={user.id} className="border-b border-slate-100 last:border-0"><td className="px-4 py-3 font-mono text-xs text-slate-500">{user.id.slice(0, 8)}…</td><td className="px-4 py-3 font-bold">{user.displayName || "StockPe member"}</td><td className="px-4 py-3 font-mono text-slate-700">+91 {user.mobile}</td><td className={`px-4 py-3 text-xs font-black ${user.mobileVerified ? "text-emerald-600" : "text-amber-600"}`}>{user.mobileVerified ? "VERIFIED" : "PENDING"}</td><td className={`px-4 py-3 text-xs font-black ${user.kycStatus === "verified" ? "text-emerald-600" : user.kycStatus === "failed" ? "text-rose-600" : "text-amber-600"}`}>{user.kycStatus.replaceAll("_", " ").toUpperCase()}</td><td className="px-4 py-3">{user.wallet ? <span className="font-mono text-xs">{user.wallet.network} · {user.wallet.address.slice(0, 8)}…{user.wallet.address.slice(-5)}</span> : <span className="text-xs text-slate-500">Not linked</span>}</td><td className="px-4 py-3 text-xs text-slate-500">Not connected</td><td className="px-4 py-3 text-xs font-bold">{user.adminRole || "ACTIVE"}</td><td className="px-4 py-3 text-xs text-slate-600">{new Date(user.joinedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</td></tr>)}{!usersLoading && users.length === 0 && <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">No users match this search.</td></tr>}{usersLoading && <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">Loading users…</td></tr>}</tbody></table></div></section><div className="mt-5 grid gap-5 md:grid-cols-2"><section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">KYC Checklist</h2><p className="mt-1 text-xs text-slate-500">PDF structure - future selected-user detail panel.</p>{[["Mobile OTP", "Available"], ["Aadhaar e-KYC", "Available"], ["Aadhaar OTP", "Available"], ["Wallet linkage", "Available"]].map(([item, state]) => <div key={item} className="mt-4 flex items-center justify-between text-sm"><span>{item}</span><span className="text-xs font-bold text-slate-500">{state}</span></div>)}</section><section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Admin Actions</h2><p className="mt-1 text-xs text-slate-500">Visual placeholders only. No account action is enabled yet.</p><div className="mt-5 grid gap-2 sm:grid-cols-2">{["View profile", "Review KYC", "View wallet history", "Freeze account"].map((label) => <Button key={label} variant="outline" disabled className="justify-start">{label}</Button>)}</div></section></div></div>;
  }
  if (page === "wallets") return <div className="mt-7"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><PreviewMetric label="Custodial wallets" value="2,418" detail="Current" tone="sky" /><PreviewMetric label="Total USDT" value="$ 1.84M" detail="Current" /><PreviewMetric label="Frozen" value="17" detail="Current" tone="rose" /><PreviewMetric label="Pending" value="31" detail="Current" tone="amber" /></div><section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Wallet Directory</h2><p className="mb-4 mt-1 text-xs text-slate-500">User wallet + internal ledger state</p><PreviewTable headers={["User", "Network", "Address", "Balance", "KYC", "Status"]} rows={[["MP24567", "TRC20", "TQn9Y2...qH8jL", "$ 17.48", "VERIFIED", "ACTIVE"], ["MP24568", "ERC20", "0x8A6Fe...c91bD", "$ 42.10", "VERIFIED", "ACTIVE"], ["MP24569", "BEP20", "0x12d8...9Ab2C", "$ 0.00", "PENDING", "REVIEW"], ["MP24570", "TRC20", "TK8u7F...jj7kP", "$ 8.50", "VERIFIED", "ACTIVE"]]} /></section></div>;
  if (page === "withdrawals") return <div className="mt-7"><section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Withdrawal Requests</h2><p className="mb-4 mt-1 text-xs text-slate-500">High-risk requests can be frozen before release.</p><PreviewTable headers={["Time", "User", "Amount", "Network", "Destination", "Status"]} rows={[["10:25", "MP24567", "$ 10.00", "TRC20", "TEW5W9...rPpd", "PENDING"], ["10:20", "MP24568", "$ 50.00", "ERC20", "0x91ab...2eF1", "REVIEW"], ["10:14", "MP24570", "$ 25.00", "BEP20", "0x7c31...5aE0", "ACTIVE"], ["10:09", "MP24571", "$ 100.00", "TRC20", "TK99x...7LmQ", "BLOCKED"]]} /></section><div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm"><b className="text-amber-700">RELEASE GATE</b><span className="ml-8 font-semibold">Confirm balance, destination network, risk score, admin policy and audit event.</span></div></div>;
  if (page === "transactions") return <div className="mt-7"><Input className="mb-5 bg-white" placeholder="Search TxID / User ID / Wallet Address" disabled /><PreviewTable headers={["TxID", "Type", "User", "Network", "Amount", "State", "Check"]} rows={[["a1b2c3...e5f66", "DEPOSIT", "MP24567", "TRC20", "$ 1,250", "PENDING", "CONTRACT OK"], ["0x7f6e...b2a1", "DEPOSIT", "MP24568", "ERC20", "$ 500", "VERIFIED", "CONTRACT OK"], ["0x2ab...c910", "DEPOSIT", "MP24570", "TRC20", "$ 10,000", "REJECTED", "FAKE CONTRACT"], ["0x91ab...2eF1", "WITHDRAW", "MP24568", "ERC20", "$ 50", "REVIEW", "RISK CHECK"]]} /></div>;
  if (page === "health") return <div className="mt-7"><div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{[["TRON NODE", "120 ms"], ["ETHEREUM NODE", "145 ms"], ["BSC NODE", "98 ms"], ["BLOCKCHAIN LISTENER", "99.9%"], ["RISK / AML API", "99.8%"], ["TX INDEXER", "99.7%"]].map(([name, metric]) => <section key={name} className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-xs font-black">{name}</p><p className="mt-5 font-black text-emerald-600">Healthy</p><p className="mt-2 text-xs text-slate-500">{metric}</p></section>)}</div><section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Fail-Closed Policy</h2><p className="mt-5 text-sm font-semibold">If a network or verification API is unhealthy, stop automatic wallet credits on that network.</p><p className="mt-5 text-sm text-slate-500">Keep deposits pending until service recovery and reconciliation. Never guess or manually mark verified without an audit trail.</p></section></div>;
  return <div className="mt-7"><div className="grid gap-5 md:grid-cols-2"><PreviewBulletCard title="Security Settings" items={["2FA for every admin", "Role-based permissions", "Two-person contract changes", "Withdrawal approval rules", "Session timeout"]} /><PreviewBulletCard title="Deposit Settings" items={["Minimum confirmations", "Supported networks", "Auto-credit policy", "Risk threshold", "Deposit limits"]} /></div><section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">Admin Audit Log</h2><p className="mb-4 mt-1 text-xs text-slate-500">Every sensitive action is recorded.</p><PreviewTable headers={["Time", "Actor", "Action", "Detail"]} rows={[["10:24", "Admin", "Approved deposit MP24567", "$ 1,250"], ["10:23", "Admin", "Rejected deposit", "Fake USDT contract"], ["10:22", "Compliance", "Updated KYC MP24520", "Verified"], ["10:19", "Security", "Blocked address", "0x91ab...2eF1"]]} /></section></div>;
}

function PreviewBulletCard({ title, items }: { title: string; items: string[] }) { return <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-black">{title}</h2><ul className="mt-5 space-y-4 text-sm text-slate-700">{items.map((item) => <li key={item} className="flex gap-3"><span className="text-violet-600">•</span>{item}</li>)}</ul></section>; }

function Nav({ icon, label, active = false, onClick }: { icon: ReactNode; label: string; active?: boolean; onClick?: () => void }) { return <button type="button" onClick={onClick} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold transition ${active ? "bg-emerald-400 text-[#06201b]" : "text-emerald-100/70 hover:bg-emerald-50/10 hover:text-white"}`}>{icon}{label}</button>; }
function Metric({ label, value, icon }: { label: string; value: string | number; icon: ReactNode }) { return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex justify-between"><p className="text-sm font-bold text-slate-500">{label}</p><span className="text-emerald-600">{icon}</span></div><p className="mt-5 text-2xl font-black">{value}</p></div>; }
function Status({ status }: { status: string }) { const styles: Record<string, string> = { DRAFT: "bg-slate-100 text-slate-600", SOON: "bg-amber-100 text-amber-800", OPEN: "bg-emerald-100 text-emerald-800", LIVE: "bg-rose-100 text-rose-700", CLOSED: "bg-indigo-100 text-indigo-700", SETTLED: "bg-teal-100 text-teal-800", CANCELLED: "bg-slate-200 text-slate-600", PENDING_REVIEW: "bg-amber-100 text-amber-800", APPROVED: "bg-sky-100 text-sky-800", COMPLETED: "bg-emerald-100 text-emerald-800", REJECTED: "bg-rose-100 text-rose-700", FAILED: "bg-rose-100 text-rose-700" }; return <span className={`rounded-full px-2.5 py-1 text-xs font-black ${styles[status] || "bg-slate-100 text-slate-600"}`}>{status}</span>; }

type StockIndex = { symbol: string; rawSymbol: string; name: string; value: string; rawValue: number; change: string; changeValue: string; isPositive: boolean; type?: string; provider?: string };
type MarketSearchItem = { instrumentCode: string; name: string; rawSymbol: string; quote?: { value?: string; rawValue?: number; change?: string; changeValue?: string; isPositive?: boolean; provider?: string } };
const contestTypeOptions = [
  ["CUSTOM", "Custom schedule"],
  ["DAY_OPEN", "Day Open · target 9:15 AM / locks 8:59 AM"],
  ["ONE_HOUR", "10 AM · target 10:00 AM / locks 8:59 AM"],
  ["MIDDAY", "Midday · target 12:00 PM / locks 10:45 AM"],
  ["CLOSING", "Closing · target 3:30 PM / locks 9:00 AM"],
  ["NEXT_DAY_CLOSE", "Next-day close · locks previous close"],
] as const;

function toStockIndex(item: MarketSearchItem): StockIndex {
  return {
    symbol: item.instrumentCode,
    rawSymbol: item.rawSymbol,
    name: item.name,
    value: item.quote?.value || "—",
    rawValue: Number(item.quote?.rawValue || 0),
    change: item.quote?.change || "0.00%",
    changeValue: item.quote?.changeValue || "0.00",
    isPositive: Boolean(item.quote?.isPositive),
    type: "INDEX",
    provider: item.quote?.provider || "fallback",
  };
}

function CreateDialog({ open, onOpenChange, form, setForm, onSubmit, apiBase }: { open: boolean; onOpenChange: (o: boolean) => void; form: ContestDraft; setForm: (f: ContestDraft) => void; onSubmit: (e: FormEvent) => void; apiBase: string }) {
  const [indices, setIndices] = useState<StockIndex[]>([]);
  const [selectedStock, setSelectedStock] = useState<StockIndex | null>(null);
  const [loadingStocks, setLoadingStocks] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState<"ALL" | "INDEX">("ALL");

  useEffect(() => {
    if (!open) return;
    fetch(`${apiBase.replace(/\/$/, "")}/market/search?q=all`)
      .then((res) => res.json())
      .then((data) => {
        const marketResponse = data as { data?: MarketSearchItem[] };
        if (marketResponse.data && Array.isArray(marketResponse.data)) {
          const supportedIndices = marketResponse.data.map(toStockIndex);
          setIndices(supportedIndices);
          if (supportedIndices.length > 0 && !selectedStock) {
            handleSelectStock(supportedIndices[0]);
          }
        }
      })
      .catch((err) => console.error("Error fetching market data:", err))
      .finally(() => setLoadingStocks(false));
  }, [open, apiBase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Optional real-time enhancement. The normal REST load/search remains the
  // fallback if a proxy, browser, or provider does not permit WebSockets.
  useEffect(() => {
    if (!open) return;
    const streamUrl = `${apiBase.replace(/^http/i, "ws").replace(/\/$/, "")}/market/live`;
    let socket: WebSocket | undefined;
    try {
      socket = new WebSocket(streamUrl);
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as { type?: string; data?: StockIndex[] };
          if (!Array.isArray(payload.data) || (payload.type !== "market_tick" && payload.type !== "market_snapshot")) return;
          setIndices((current) => current.map((index) => {
            const update = payload.data?.find((quote) => quote.rawSymbol === index.rawSymbol);
            return update ? { ...index, ...update, type: "INDEX" } : index;
          }));
          setSelectedStock((current) => {
            const update = payload.data?.find((quote) => quote.rawSymbol === current?.rawSymbol);
            return update && current ? { ...current, ...update, type: "INDEX" } : current;
          });
        } catch { /* Ignore malformed optional market stream messages. */ }
      };
    } catch { /* The REST selector continues to work without the stream. */ }
    return () => socket?.close();
  }, [open, apiBase]);

  // Search only registered instruments that the current demo contest schema supports.
  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.length < 2) return;
    const timer = setTimeout(() => {
      setLoadingStocks(true);
      fetch(`${apiBase.replace(/\/$/, "")}/market/search?q=${encodeURIComponent(searchQuery)}`)
        .then((res) => res.json())
        .then((resData) => {
          const marketResponse = resData as { data?: MarketSearchItem[] };
          const matchingInstruments = marketResponse.data;
          if (Array.isArray(matchingInstruments) && matchingInstruments.length > 0) {
            setIndices((prev) => {
              const map = new Map(prev.map((i) => [i.symbol, i]));
              matchingInstruments.map(toStockIndex).forEach((item: StockIndex) => map.set(item.symbol, item));
              return Array.from(map.values());
            });
          }
        })
        .catch((err) => console.error("Search error:", err))
        .finally(() => setLoadingStocks(false));
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery, apiBase]);

  function handleSelectStock(stock: StockIndex) {
    setSelectedStock(stock);
    const cleanSymbol = stock.symbol.replace(/[^a-zA-Z0-9]/g, "");
    const generatedId = `${cleanSymbol.toLowerCase()}-${Date.now().toString().slice(-5)}`;
    
    setForm({
      ...form,
      publicId: generatedId,
      instrumentCode: cleanSymbol,
      title: `${stock.name} Prediction`,
      question: `Will ${stock.name} close above ₹${stock.value} by market close?`,
      settlementSource: `${stock.name} official closing value`,
    });
  }

  const filteredList = useMemo(() => {
    return indices.filter((stk) => {
      const matchesCat = category === "ALL" || (category === "INDEX" ? stk.type === "INDEX" : stk.type !== "INDEX");
      const matchesSearch =
        !searchQuery.trim() ||
        stk.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        stk.symbol.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [indices, category, searchQuery]);

  const field = (key: keyof ContestDraft, label: string, type = "text") => <label className="text-sm font-bold text-slate-700">{label}<Input className="mt-1.5" type={type} step={type === "number" ? "any" : undefined} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required /></label>;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create contest</DialogTitle>
          <DialogDescription>Select an index to auto-fill a virtual-credit demo contest.</DialogDescription>
        </DialogHeader>

        {/* Index selector: source/provider details stay internal, not in admin UI. */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-slate-900">
              Select index
            </span>
            {loadingStocks && <span className="text-xs font-semibold text-slate-500 animate-pulse">Refreshing prices…</span>}
          </div>

          {/* Search Bar & Category Filters */}
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="Search supported indices (e.g. NIFTY, SENSEX, BANK)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-white text-xs h-8"
            />
            <div className="flex gap-1">
              {(["ALL", "INDEX"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold transition-all ${
                    category === cat
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-emerald-50"
                  }`}
                >
                  {cat === "ALL" ? "All" : "Indices"}
                </button>
              ))}
            </div>
          </div>

          {/* Clean selectable price cards. */}
          <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto pt-1 sm:grid-cols-2 md:grid-cols-3">
            {filteredList.map((stk) => {
              const isSelected = selectedStock?.symbol === stk.symbol || form.instrumentCode === stk.symbol.replace(/[^a-zA-Z0-9]/g, "");
              return (
                <button
                  key={stk.symbol}
                  type="button"
                  onClick={() => handleSelectStock(stk)}
                  className={`min-h-28 rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? "border-emerald-500 bg-white ring-1 ring-emerald-500 shadow-sm"
                      : "border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/30"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`grid size-4 place-items-center rounded-full border-2 ${isSelected ? "border-emerald-600" : "border-slate-300"}`}>
                      {isSelected && <span className="size-2 rounded-full bg-emerald-600" />}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900">{stk.name}</span>
                  </span>
                  <span className="mt-3 block text-xl font-black tracking-tight text-slate-950">₹{stk.value}</span>
                  <span className={`mt-1 block text-sm font-bold ${stk.isPositive ? "text-emerald-600" : "text-rose-600"}`}>
                    {stk.isPositive ? "▲" : "▼"} {stk.change}
                  </span>
                </button>
              );
            })}
            {filteredList.length === 0 && !loadingStocks && (
              <p className="col-span-full py-3 text-xs text-slate-500">No supported index matches this search.</p>
            )}
          </div>
        </div>

        <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2 mt-2">
          {field("title", "Contest title")}
          {field("publicId", "Public ID")}
          {field("instrumentCode", "Instrument code")}
          {field("entryCredits", "Entry amount (Demo USDT, whole units)", "number")}
          {field("prizePoolCredits", "Prize pool (Demo USDT, whole units)", "number")}
          {field("playerCapacity", "Player capacity", "number")}
          <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-extrabold">Rank-wise prize distribution</p>
            <p className="mt-1 text-amber-900/80">The Figma prize schedule is applied automatically at settlement: 1st 40%, 2nd 20%, 3rd 15%, ranks 4–5 10%, ranks 6–10 8%, ranks 11–50 5%, and ranks 51–100 2%.</p>
          </div>
          <label className="text-sm font-bold text-slate-700">Lifecycle mode<select className="mt-1.5 h-10 w-full rounded-md border border-slate-200 bg-white px-3" value={form.lifecycleMode} onChange={(e) => setForm({ ...form, lifecycleMode: e.target.value })}><option value="SCHEDULED">Scheduled automatically</option><option value="MANUAL">Manual status control</option></select></label>
          <label className="text-sm font-bold text-slate-700">Contest type<select className="mt-1.5 h-10 w-full rounded-md border border-slate-200 bg-white px-3" value={form.contestType} onChange={(e) => setForm({ ...form, contestType: e.target.value })}>{contestTypeOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="sm:col-span-2 text-sm font-bold text-slate-700">
            Question
            <textarea
              className="mt-1.5 min-h-20 w-full rounded-md border border-slate-200 p-3"
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
              required
            />
          </label>
          {field("opensAt", "Entry opens at", "datetime-local")}
          {field("liveAt", "Prediction closes / Live at", "datetime-local")}
          {field("closesAt", "Contest closes at", "datetime-local")}
          <label className="sm:col-span-2 text-sm font-bold text-slate-700">
            Settlement source
            <Input
              className="mt-1.5"
              value={form.settlementSource}
              onChange={(e) => setForm({ ...form, settlementSource: e.target.value })}
              required
            />
          </label>
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
              Create Draft Contest
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}


function SettleDialog({ contest, onOpenChange, closingValue, setClosingValue, onSubmit }: { contest: Contest | null; onOpenChange: (o: boolean) => void; closingValue: string; setClosingValue: (s: string) => void; onSubmit: (e: FormEvent) => void }) { return <Dialog open={Boolean(contest)} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>Settle {contest?.title}</DialogTitle><DialogDescription>Enter final demo closing value. Closest saved prediction wins; ties split the pool.</DialogDescription></DialogHeader><form onSubmit={onSubmit} className="space-y-4"><Input type="number" step="0.01" placeholder="Final closing value" value={closingValue} onChange={(e) => setClosingValue(e.target.value)} required /><DialogFooter><Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">Confirm settlement</Button></DialogFooter></form></DialogContent></Dialog>; }

function PayoutDialog({ contest, winners, amount, setAmount, onOpenChange = () => {}, onCreate }: { contest: Contest | null; winners: WinnerEntry[]; amount: string; setAmount: (value: string) => void; onOpenChange?: (open: boolean) => void; onCreate: (entryId: string) => void }) { return <Dialog open={Boolean(contest)} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>Create demo test payout</DialogTitle><DialogDescription>This creates a review-only test record. It will not send USDT, credit a balance, or create a blockchain transaction.</DialogDescription></DialogHeader><div className="space-y-4"><p className="text-sm font-bold">{contest?.title}</p><label className="block text-sm font-bold text-slate-700">Manual test amount (Demo USDT)<Input className="mt-1.5" type="number" min="0.000001" step="0.000001" placeholder="e.g. 5.000000" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>{winners.length === 0 ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">No eligible winner with a linked TRC20 wallet was found. Link a test wallet before creating the payout.</p> : <div className="space-y-2">{winners.map((winner) => <div key={winner.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3"><div><p className="font-bold">{winner.mobile}</p><p className="text-xs text-slate-500">Won {winner.reward_credits} demo credits</p></div><Button size="sm" disabled={!Number(amount) || Number(amount) <= 0} onClick={() => onCreate(winner.id)}>Add to review</Button></div>)}</div>}<p className="text-xs leading-5 text-slate-500">The amount is intentionally entered manually for the demo. There is no approved credits-to-USDT conversion rule yet.</p></div></DialogContent></Dialog>; }
