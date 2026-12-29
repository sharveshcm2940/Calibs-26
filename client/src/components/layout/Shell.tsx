import { AnimatePresence, motion } from "framer-motion";
import { Bell, ChartNoAxesColumn, Clock3, Compass, Droplets, Layers, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Scale, Search, Settings, SlidersHorizontal, UsersRound, Waypoints, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "../../api/client";
import { useActiveJobs, useMe, useNotifications, useWrite } from "../../api/hooks";
import { ago, cx, plural, useDebounced } from "../../lib/format";
import { useMode } from "../../lib/mode";
import { IconButton, Popover } from "../ui/core";

const MAIN: [string, string, LucideIcon][] = [["/", "Overview", ChartNoAxesColumn], ["/radar", "Opportunity Radar", Compass], ["/competitors", "Competitor Intelligence", Scale], ["/leakage", "Revenue Leakage", Droplets], ["/decision-makers", "Decision Makers", UsersRound], ["/solutions", "Solution Matching", Waypoints]];
const MORE: [string, string, LucideIcon][] = [["/opportunities", "All Opportunities", Layers], ["/history", "Research History", Clock3], ["/settings", "Settings", Settings]];

const Mark = () => <svg viewBox="0 0 32 32" className="size-6 shrink-0" aria-hidden><rect width="32" height="32" rx="6" fill="#242521" /><path d="M8 24 24 8" stroke="#F6F5F1" strokeWidth="5" /><path d="M17 24 24 17" stroke="#A66B4F" strokeWidth="5" /></svg>;

function Nav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const group = (items: typeof MAIN) => (
    <ul className="space-y-0.5">{items.map(([to, label, Icon]) => (
      <li key={to}><NavLink to={to} end={to === "/"} onClick={onNavigate} title={collapsed ? label : undefined} aria-label={label}
        className={({ isActive }) => cx("group relative flex h-9 items-center gap-2.5 rounded-md text-sm transition-colors", collapsed ? "justify-center" : "px-2.5", isActive ? "bg-surface font-medium text-ink ring-1 ring-line" : "text-soft hover:bg-[#eceae3] hover:text-ink")}>
        {({ isActive }) => <><Icon className={cx("size-4 shrink-0", isActive ? "text-accent" : "text-muted group-hover:text-soft")} strokeWidth={1.75} />{!collapsed && label}</>}
      </NavLink></li>
    ))}</ul>
  );
  return <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-2 scroll-thin">{group(MAIN)}<hr className="my-4 border-line" />{group(MORE)}</nav>;
}

function GlobalSearch() {
  const { mode } = useMode();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const q = useDebounced(text.trim(), 200);
  type R = { businesses: { id: string; name: string; industry: string | null; city: string | null; score: number }[]; people: { id: string; fullName: string; designation: string; business: { id: string; name: string } }[] };
  const { data, isFetching } = useQuery({ queryKey: ["search", mode, q], queryFn: () => api<R>(`/search${qs({ q, mode })}`), enabled: q.length >= 2 });
  const hits = [
    ...(data?.businesses ?? []).map((b) => ({ key: b.id, to: `/opportunities/${b.id}`, title: b.name, note: [b.industry, b.city].filter(Boolean).join(", "), end: String(b.score) })),
    ...(data?.people ?? []).map((p) => ({ key: p.id, to: `/opportunities/${p.business.id}/people`, title: p.fullName, note: `${p.designation}, ${p.business.name}`, end: "" })),
  ];
  useEffect(() => setCursor(0), [q]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); input.current?.select(); } };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const go = (to: string) => { setOpen(false); setText(""); input.current?.blur(); navigate(to); };
  const show = open && q.length >= 2;
  return (
    <div className="relative w-full max-w-md" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" strokeWidth={1.75} />
      <input ref={input} role="combobox" aria-expanded={show} aria-controls="search-hits" aria-activedescendant={show && hits[cursor] ? `hit-${cursor}` : undefined} aria-label="Search businesses and people" placeholder="Search" value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, hits.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
          if (e.key === "Enter" && show && hits[cursor]) go(hits[cursor].to);
          if (e.key === "Escape") setOpen(false);
        }}
        className="h-9 w-full rounded-md border border-line bg-surface pr-2 pl-8.5 sm:pr-16 text-sm transition-colors placeholder:text-muted hover:border-line-strong focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none" />
      <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 font-sans text-xs text-muted sm:block">Ctrl K</kbd>
      {show && <ul id="search-hits" role="listbox" className="absolute top-full z-30 mt-1.5 w-full overflow-hidden rounded-lg border border-line-strong bg-surface p-1 shadow-[0_8px_24px_-12px_rgb(36_37_33/0.25)]">
        {hits.map((h, i) => <li key={h.key} id={`hit-${i}`} role="option" aria-selected={i === cursor} onPointerEnter={() => setCursor(i)} onPointerDown={(e) => { e.preventDefault(); go(h.to); }} className={cx("flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-sm", i === cursor && "bg-canvas")}><span className="min-w-0 flex-1"><span className="block truncate font-medium">{h.title}</span><span className="block truncate text-xs text-muted">{h.note}</span></span><span className="figures text-muted">{h.end}</span></li>)}
        {!hits.length && <li className="px-3 py-4 text-center text-sm text-muted">{isFetching ? "Searching" : `Nothing matches “${q}”`}</li>}
      </ul>}
    </div>
  );
}

function Notifications() {
  const { data } = useNotifications();
  const read = useWrite(() => api("/notifications/read", { method: "POST" }), { keys: [["notifications"]] });
  const client = useQueryClient();
  // A new notification means a job has finished, so every open list may be out of date.
  const latest = data?.items[0]?.id;
  const seen = useRef(latest);
  useEffect(() => { if (seen.current !== undefined && latest !== seen.current) void client.invalidateQueries({ predicate: (q) => !["me", "sources", "notifications"].includes(String(q.queryKey[0])) }); seen.current = latest ?? ""; }, [latest, client]);
  const unread = data?.unread ?? 0;
  return (
    <Popover className="w-[min(22rem,calc(100vw-2rem))]" button={(p) => <span className="relative inline-flex"><IconButton label={unread ? `Notifications, ${unread} unread` : "Notifications"} icon={Bell} {...p} />{unread > 0 && <span className="pointer-events-none absolute top-1 right-1 size-2 rounded-full bg-accent ring-2 ring-canvas" />}</span>}>
      {(close) => <>
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5"><h2 className="text-sm">Notifications</h2>{unread > 0 && <button onClick={() => read.mutate()} className="text-xs text-accent-deep hover:underline">Mark all as read</button>}</div>
        <ul className="max-h-96 overflow-y-auto scroll-thin">
          {data?.items.map((n) => { const inner = <><span className="flex items-baseline justify-between gap-3"><span className={cx("text-sm", !n.readAt && "font-medium")}>{n.title}</span><span className="shrink-0 text-xs text-muted">{ago(n.createdAt)}</span></span><span className={cx("mt-0.5 block text-sm", n.isError ? "text-bad" : "text-muted")}>{n.body}</span></>; return <li key={n.id} className="border-b border-line last:border-0">{n.link ? <Link to={n.link} onClick={close} className="block px-4 py-3 hover:bg-sunken">{inner}</Link> : <div className="px-4 py-3">{inner}</div>}</li>; })}
          {!data?.items.length && <li className="px-4 py-8 text-center text-sm text-muted">You'll hear here when research finishes.</li>}
        </ul>
      </>}
    </Popover>
  );
}

function Profile() {
  const { data: me } = useMe();
  const client = useQueryClient();
  const navigate = useNavigate();
  const logout = useWrite(() => api("/auth/logout", { method: "POST" }), { keys: [], onSuccess: () => { client.clear(); navigate("/login"); } });
  if (!me) return null;
  const item = "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-soft hover:bg-canvas hover:text-ink";
  return (
    <Popover className="w-60 p-1" button={(p) => <button aria-label="Your account" {...p} className="flex size-8 items-center justify-center rounded-full bg-[#e6e1d6] text-xs font-medium text-ink hover:bg-[#dcd6c8]">{me.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}</button>}>
      {(close) => <><div className="border-b border-line px-2.5 pt-2 pb-3"><p className="truncate text-sm font-medium">{me.name}</p><p className="truncate text-xs text-muted">{me.email}</p></div><div className="pt-1"><Link to="/settings" onClick={close} className={item}><SlidersHorizontal className="size-4" strokeWidth={1.75} />Workspace settings</Link><button onClick={() => logout.mutate()} className={item}><LogOut className="size-4" strokeWidth={1.75} />Sign out</button></div></>}
    </Popover>
  );
}

export function ModeSwitch() {
  const { mode, setMode } = useMode();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <div role="group" aria-label="Data shown" className="flex shrink-0 rounded-md bg-[#eceae3] p-0.5 text-xs font-medium">
      {(["live", "demo"] as const).map((m) => <button key={m} aria-pressed={mode === m} onClick={() => { setMode(m); if (/^\/opportunities\/./.test(pathname)) navigate("/opportunities"); }} className={cx("h-7 rounded-[4px] px-2.5 transition-colors", mode === m ? "bg-surface text-ink ring-1 ring-line" : "text-muted hover:text-ink")}>{m === "live" ? "Live" : "Demo"}</button>)}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("osi.sidebar") === "1");
  const [drawer, setDrawer] = useState(false);
  const { mode, setMode } = useMode();
  const { data: active } = useActiveJobs();
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const toggle = () => { localStorage.setItem("osi.sidebar", collapsed ? "0" : "1"); setCollapsed(!collapsed); };
  useEffect(() => { window.scrollTo(0, 0); }, [pathname.split("/").slice(0, 3).join("/")]);
  useEffect(() => { if (!drawer) return; const k = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [drawer]);
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only z-50 rounded-md bg-ink px-3 py-2 text-canvas focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <aside className={cx("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line transition-[width] duration-200 lg:flex", collapsed ? "w-16" : "w-60")}>
        <Link to="/" className={cx("flex h-15 items-center gap-2.5", collapsed ? "justify-center" : "px-5")} aria-label="OneSash Intelligence, overview"><Mark />{!collapsed && <span className="leading-tight"><span className="block text-sm font-semibold">OneSash</span><span className="block text-xs text-muted">Intelligence</span></span>}</Link>
        <Nav collapsed={collapsed} />
        <div className="border-t border-line p-3"><button onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className={cx("flex h-9 w-full items-center gap-2.5 rounded-md text-sm text-muted hover:bg-[#eceae3] hover:text-ink", collapsed ? "justify-center" : "px-2.5")}>{collapsed ? <PanelLeftOpen className="size-4" strokeWidth={1.75} /> : <><PanelLeftClose className="size-4" strokeWidth={1.75} />Collapse</>}</button></div>
      </aside>
      <AnimatePresence>{drawer && <>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={() => setDrawer(false)} className="fixed inset-0 z-40 bg-ink/30 lg:hidden" />
        <motion.div role="dialog" aria-modal="true" aria-label="Menu" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }} className="fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-line bg-canvas lg:hidden">
          <div className="flex h-15 items-center justify-between px-5"><span className="flex items-center gap-2.5 text-sm font-semibold"><Mark />OneSash Intelligence</span><IconButton autoFocus label="Close menu" icon={X} onClick={() => setDrawer(false)} /></div><Nav onNavigate={() => setDrawer(false)} />
        </motion.div>
      </>}</AnimatePresence>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-15 items-center gap-2 border-b border-line bg-canvas px-4 sm:gap-3 sm:px-8">
          <IconButton label="Open menu" icon={Menu} onClick={() => setDrawer(true)} className="-ml-1.5 lg:hidden" />
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
            {!!active?.count && <Link to="/history" className="hidden items-center gap-2 text-sm text-soft hover:text-ink md:flex"><span className="size-1.5 animate-pulse rounded-full bg-accent" />{plural(active.count, "job")} running</Link>}
            <time className="hidden text-sm whitespace-nowrap text-muted xl:block" dateTime={new Date().toISOString().slice(0, 10)}>{new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long" })}</time>
            <ModeSwitch /><Notifications /><Profile />
          </div>
        </header>
        {mode === "demo" && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#eadfc4] bg-warn-wash px-4 py-2 text-sm text-warn sm:px-8"><strong className="font-semibold">DEMO</strong><span>Every business, person and figure in this view is fictional.</span><button onClick={() => setMode("live")} className="font-medium underline underline-offset-3">Show live data</button></div>}
        <main id="main" ref={main} tabIndex={-1} className="mx-auto max-w-[84rem] px-4 py-7 outline-none sm:px-8">{children}</main>
      </div>
    </div>
  );
}
