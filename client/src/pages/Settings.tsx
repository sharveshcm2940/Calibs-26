import type { SourceDto } from "@onesash/shared";
import { Plus } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../api/client";
import { useDemoStatus, useMe, useSources, useTeam, useWrite } from "../api/hooks";
import { useLoadDemo } from "../components/business/DemoOffer";
import { Button, Dialog, DialogForm, Field, Input, PageHead, Panel, Select, SkeletonRows, Tag, type Tone } from "../components/ui/core";
import { plural, useTitle } from "../lib/format";
import { useMode } from "../lib/mode";

const Section = ({ id, title, note, children }: { id: string; title: string; note: string; children: ReactNode }) => <section id={id} className="grid scroll-mt-20 gap-x-10 gap-y-4 border-t border-line py-8 first:border-0 first:pt-0 lg:grid-cols-[16rem_1fr]"><div><h2 className="text-lg">{title}</h2><p className="mt-1 text-sm leading-relaxed text-muted">{note}</p></div><div className="min-w-0">{children}</div></section>;
const STATE: Record<SourceDto["state"], [Tone, string]> = { READY: ["good", "Ready"], NEEDS_CREDENTIALS: ["warn", "Needs credentials"], MANUAL_ONLY: ["outline", "Links only"] };
const data = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };

function Account() {
  const { data: me } = useMe();
  const [done, setDone] = useState(0);
  const name = useWrite((b: object) => api("/auth/me", { method: "PATCH", body: b }), { success: "Name saved", keys: [["me"], ["team"]] });
  const pw = useWrite((b: object) => api("/auth/password", { method: "POST", body: b }), { success: "Password changed. Other devices are signed out", keys: [], onSuccess: () => setDone((n) => n + 1) });
  if (!me) return null;
  return <Panel className="divide-y divide-line">
    <form onSubmit={(e) => name.mutate(data(e))} className="flex flex-wrap items-end gap-3 p-5"><div className="min-w-0 flex-1 basis-52"><Field label="Name">{(p) => <Input {...p} name="name" defaultValue={me.name} required />}</Field></div><div className="min-w-0 flex-1 basis-52"><Field label="Email">{(p) => <Input {...p} value={me.email} disabled className="bg-sunken text-muted" />}</Field></div><Button type="submit" busy={name.isPending}>Save name</Button></form>
    <form key={done} onSubmit={(e) => pw.mutate(data(e))} className="flex flex-wrap items-end gap-3 p-5"><div className="min-w-0 flex-1 basis-52"><Field label="Current password">{(p) => <Input {...p} name="current" type="password" autoComplete="current-password" required />}</Field></div><div className="min-w-0 flex-1 basis-52"><Field label="New password, 12 characters or more">{(p) => <Input {...p} name="next" type="password" autoComplete="new-password" minLength={12} required />}</Field></div><Button type="submit" busy={pw.isPending}>Change password</Button></form>
  </Panel>;
}
function Team() {
  const { data: me } = useMe();
  const team = useTeam();
  const [adding, setAdding] = useState(false);
  const admin = me?.role === "ADMIN";
  const add = useWrite((b: object) => api("/team", { method: "POST", body: b }), { quiet: true, success: "Team member added", keys: [["team"]], onSuccess: () => setAdding(false) });
  const set = useWrite(({ id, isActive }: { id: string; isActive: boolean }) => api(`/team/${id}`, { method: "PATCH", body: { isActive } }), { success: "Access updated", keys: [["team"]] });
  return <Panel>{!team.data ? <SkeletonRows rows={2} /> : <ul className="divide-y divide-line">{team.data.map((u) => <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm"><span className="min-w-0 flex-1 basis-48"><span className="block font-medium">{u.name}</span><span className="text-muted">{u.email}</span></span><span className="text-soft">{u.role === "ADMIN" ? "Administrator" : "Member"}</span>{!u.isActive && <Tag tone="bad">Deactivated</Tag>}{admin && u.id !== me.id && <Button small variant="quiet" onClick={() => set.mutate({ id: u.id, isActive: !u.isActive })}>{u.isActive ? "Deactivate" : "Reactivate"}</Button>}</li>)}</ul>}
    {admin && <div className="border-t border-line px-5 py-3"><Button small icon={Plus} onClick={() => setAdding(true)}>Add team member</Button></div>}
    {adding && <Dialog title="Add a team member" note="Share the password with them privately. They can change it here after signing in." onClose={() => setAdding(false)}><DialogForm submit="Add member" busy={add.isPending} error={add.error} onClose={() => setAdding(false)} onSubmit={(d) => add.mutate(d)}><Field label="Name">{(p) => <Input {...p} name="name" required autoFocus />}</Field><Field label="Email">{(p) => <Input {...p} name="email" type="email" required />}</Field><Field label="Starting password" hint="12 characters or more">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={12} required />}</Field><Field label="Role">{(p) => <Select {...p} name="role" defaultValue="MEMBER" options={[{ value: "MEMBER", label: "Member" }, { value: "ADMIN", label: "Administrator" }]} />}</Field></DialogForm></Dialog>}
  </Panel>;
}
function Sources() {
  const s = useSources();
  return <Panel>{!s.data ? <SkeletonRows /> : <ul className="divide-y divide-line">{s.data.map((x) => <li key={x.key} className="px-5 py-4 text-sm"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="text-base">{x.name}</h3><Tag tone={STATE[x.state][0]}>{STATE[x.state][1]}</Tag><span className="text-muted sm:ml-auto">{x.access}</span></div><p className="mt-1 max-w-[72ch] leading-relaxed text-soft">{x.note}</p>{x.state === "NEEDS_CREDENTIALS" && <p className="mt-1.5 text-muted">Set {x.env.map((e, i) => <span key={e}>{i > 0 && " and "}<code className="rounded-sm bg-canvas px-1 py-0.5 text-xs text-ink">{e}</code></span>)} on the server, then restart the API and worker.</p>}</li>)}</ul>}</Panel>;
}
function Demo() {
  const { data: d } = useDemoStatus();
  const { data: me } = useMe();
  const { setMode } = useMode();
  const load = useLoadDemo();
  const [asking, setAsking] = useState(false);
  const clear = useWrite(() => api("/demo", { method: "DELETE" }), { success: "Demo records removed", onSuccess: () => { setMode("live"); setAsking(false); } });
  return <Panel className="flex flex-wrap items-center gap-4 p-5 text-sm"><p className="flex-1 basis-56 text-soft">{d?.count ? `${plural(d.count, "fictional business", "fictional businesses")} loaded.` : "No demo records are loaded."}</p>{me?.role !== "ADMIN" ? <span className="text-muted">Only an administrator can change this.</span> : d?.count ? <Button variant="danger" onClick={() => setAsking(true)}>Remove demo records</Button> : <Button busy={load.isPending} onClick={() => load.mutate()}>Load demo records</Button>}
    {asking && <Dialog title="Remove demo records?" note="Live data is not affected. You can load the demo again later." onClose={() => setAsking(false)}><DialogForm danger submit="Remove demo records" busy={clear.isPending} onClose={() => setAsking(false)} onSubmit={() => clear.mutate()} /></Dialog>}</Panel>;
}

export default function Settings() {
  useTitle("Settings");
  const { hash } = useLocation();
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  return <><PageHead title="Settings" /><div>
    <Section id="account" title="Your account" note="Changing your password signs out your other devices."><Account /></Section>
    <Section id="team" title="Team" note="Everyone shares one workspace. Administrators manage access, delete businesses and control demo data."><Team /></Section>
    <Section id="sources" title="Sources" note="Only sources marked Ready are searched. Credentials are read from the server environment and never shown here."><Sources /></Section>
    <Section id="engine" title="Analysis engine" note="How findings, recommendations and scores are produced."><Panel className="p-5 text-sm"><div className="flex items-center gap-3"><h3 className="text-base">Rules engine</h3><Tag tone="good">Active</Tag></div><p className="mt-1.5 max-w-[72ch] leading-relaxed text-soft">Every finding and score comes from fixed rules applied to recorded evidence, so the same evidence always gives the same result. No AI provider is connected, and nothing is labelled as AI inference.</p></Panel></Section>
    <Section id="demo" title="Demo workspace" note="Fictional records for exploring the product. They never mix with live data."><Demo /></Section>
  </div></>;
}
