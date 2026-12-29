import { BAND_LABEL, COMPANY_SIZE_LABEL, PIPELINE_STATUS_LABEL, SCORE_COMPONENTS, SOURCE_LABEL, type BusinessDetail } from "@onesash/shared";
import { motion } from "framer-motion";
import { ArrowLeft, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useBusiness, useMe, useSources, useWrite } from "../../api/hooks";
import { place } from "../../components/business/BusinessTable";
import { Comparison } from "../../components/business/Comparison";
import { FindingCard } from "../../components/business/FindingCard";
import { AddSource, IndustryInput } from "../../components/business/forms";
import { JobTag, KindTag, LevelMark, ProvenanceTag, ScoreStrip, ServiceTag, SourceLink, TypeMark } from "../../components/business/marks";
import { Outreach } from "../../components/business/Outreach";
import { PersonCard, PersonForm } from "../../components/business/PersonCard";
import { Recommendation } from "../../components/business/Recommendation";
import { Button, Dialog, DialogForm, Empty, ErrorState, Field, IconButton, Input, Panel, PanelHead, Select, Skeleton, SkeletonRows, Textarea, toOptions } from "../../components/ui/core";
import { useToast } from "../../components/ui/toast";
import { ago, cx, dateTime, moneyFull, plural, useTitle } from "../../lib/format";

type P = { b: BusinessDetail };
const TABS = [["", "Overview"], ["research", "Business research"], ["competitors", "Competitors"], ["leakage", "Revenue opportunities"], ["people", "Decision makers"], ["solution", "Solution"], ["outreach", "Outreach"], ["evidence", "Evidence and sources"]] as const;
const busy = (b: BusinessDetail, type: string) => b.jobs.some((j) => j.type === type && (j.status === "QUEUED" || j.status === "RUNNING"));

function useResearch(b: BusinessDetail) {
  return useWrite((force: boolean) => api(`/businesses/${b.id}/research`, { method: "POST", body: { force } }), { success: "Research started" });
}
function ResearchPrompt({ b, title }: P & { title: string }) {
  const start = useResearch(b);
  const running = busy(b, "BUSINESS_RESEARCH");
  if (!b.website) return <Empty title={title}>Add a website with “Edit details” to research this business.</Empty>;
  return <Empty title={running ? "Research is running" : title} action={!running && <Button variant="primary" busy={start.isPending} onClick={() => start.mutate(false)}>Start research</Button>}>{running ? "Pages are read one at a time, so this can take a minute or two." : b.website.fetchError ?? `Reads a few public pages on ${b.website.domain}, within its robots.txt.`}</Empty>;
}

function Preview({ b }: P) {
  const w = b.website;
  const s = w?.snapshot;
  if (!w) return null;
  return <Panel><PanelHead title="Website preview" note="How the site describes itself"><SourceLink url={w.url}>Open site</SourceLink></PanelHead><div className="mx-5 mb-5 overflow-hidden rounded-md border border-line"><div className="flex items-center gap-2 border-b border-line bg-sunken px-3 py-2 text-xs text-muted"><span className="truncate">{w.url}</span>{s && <span className="ml-auto shrink-0">{s.https ? "Secure" : "Not secure"}</span>}</div><div className="px-4 py-4">{s ? <><p className="text-lg font-medium">{s.title ?? "No page title"}</p><p className="mt-1 text-sm leading-relaxed text-soft">{s.description ?? "No meta description"}</p>{s.services.length > 0 && <p className="mt-3 text-sm text-muted">{s.services.slice(0, 6).join(", ")}</p>}<p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted"><ProvenanceTag value={w.provenance} />Read {ago(w.fetchedAt!)}</p></> : <p className="text-sm text-muted">{w.fetchError ?? "Not read yet."}</p>}</div></div></Panel>;
}

function ScorePanel({ b }: P) {
  const s = b.scoreDetail;
  if (!s) return null;
  return <Panel><PanelHead title="Why this score" note={`${s.total} of 100, ${BAND_LABEL[s.band].toLowerCase()}`} /><ul className="px-5 pb-3">{SCORE_COMPONENTS.map(({ key, label }) => { const c = s.components.find((x) => x.key === key); if (!c) return null; return <li key={key} className="border-t border-line py-3 text-sm"><div className="flex items-center gap-4"><span className="flex-1 font-medium">{label}</span><span className="hidden h-1 w-28 rounded-[1px] bg-line sm:block"><span className="block h-full rounded-[1px] bg-accent" style={{ width: `${(c.points / c.maxPoints) * 100}%` }} /></span><span className="figures w-14 text-right">{c.points} / {c.maxPoints}</span></div><p className="mt-1 max-w-[62ch] leading-relaxed text-muted">{c.reasons.join(" ")}</p></li>; })}</ul></Panel>;
}

const Row = ({ k, children }: { k: string; children: ReactNode }) => <div className="flex justify-between gap-6 border-t border-line py-2.5"><dt className="shrink-0 text-muted">{k}</dt><dd className="min-w-0 text-right">{children}</dd></div>;

function OverviewTab({ b }: P) {
  const s = b.scoreDetail;
  return <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
    <div className="min-w-0 space-y-5">
      {b.recommendation ? <Panel><PanelHead title="Recommended approach" /><div className="px-5 pb-5"><Recommendation r={b.recommendation} /></div></Panel> : <Panel><ResearchPrompt b={b} title="No recommendation yet" /></Panel>}
      <ScorePanel b={b} />
    </div>
    <div className="min-w-0 space-y-5">
      <Panel><PanelHead title="Assessment" note="Three separate measures" /><dl className="px-5 pb-4 text-sm"><div className="border-t border-line py-3"><dt className="flex justify-between"><span className="text-muted">Buying potential</span><LevelMark value={b.buyingPotential} label="" /></dt><dd className="mt-1 leading-relaxed text-muted">{s?.buyingPotentialReason}</dd></div><div className="border-t border-line py-3"><dt className="flex justify-between"><span className="text-muted">Potential client value</span><span className="figures">{b.estimatedValue ? moneyFull(b.estimatedValue) : "Not set"}</span></dt><dd className="mt-1 leading-relaxed text-muted">{b.estimatedValueNote ?? "Your own estimate. The system never fills this in."}</dd></div><div className="border-t border-line py-3"><dt className="flex justify-between"><span className="text-muted">Research confidence</span><span className="figures">{b.researchConfidence} of 100</span></dt><dd><details className="mt-1 text-muted"><summary className="hover:text-ink">What counts towards it</summary><ul className="mt-1.5 space-y-0.5">{s?.researchConfidenceReasons.map((r) => <li key={r}>{r}</li>)}</ul></details></dd></div></dl></Panel>
      <Panel><PanelHead title="Business details" /><dl className="px-5 pb-4 text-sm"><Row k="Industry">{b.industry ?? "Not set"}</Row><Row k="Location">{[b.city, b.country].filter(Boolean).join(", ") || "Not set"}</Row><Row k="Company size">{COMPANY_SIZE_LABEL[b.size]}</Row>{b.address && <Row k="Address">{b.address}</Row>}{b.phone && <Row k="Phone">{b.phone}</Row>}<Row k="Website">{b.website ? <SourceLink url={b.website.url} /> : "Not set"}</Row><Row k="Found through">{b.source ? <SourceLink url={b.source.url}>{SOURCE_LABEL[b.source.key]}</SourceLink> : "Not recorded"}</Row></dl></Panel>
      <Preview b={b} />
    </div>
  </div>;
}

function ResearchTab({ b }: P) {
  const s = b.website?.snapshot;
  const start = useResearch(b);
  if (!s) return <Panel><ResearchPrompt b={b} title="This website hasn't been read yet" /></Panel>;
  const yes = (u: string | null, t = "Found") => (u ? <SourceLink url={u}>{t}</SourceLink> : <span className="text-muted">{s.clientRendered ? "Can't tell" : "Not found"}</span>);
  const flag = (v: boolean) => (v ? "Yes" : <span className="text-warn">No</span>);
  const groups: [string, [string, ReactNode][]][] = [
    ["Customer journey", [["Enquiry form", yes(s.enquiryFormUrl)], ["Booking", yes(s.bookingUrl)], ["Quote request", yes(s.quoteUrl)], ["Catalogue or projects", yes(s.catalogueUrl)], ["Online shop", yes(s.storeUrl)], ["Customer login", yes(s.portalUrl)]]],
    ["Contact", [["Tappable phone links", s.phoneLinks], ["WhatsApp", s.whatsapp ? "Yes" : "Not found"], ["Chat tool", s.chatWidget ?? "Not found"], ["Published addresses", s.emails.length ? <span className="break-all">{s.emails.join(", ")}</span> : "None"]]],
    ["Search fundamentals", [["Meta description", flag(!!s.description)], ["Main heading", s.h1[0] ?? <span className="text-warn">Missing</span>], ["Structured data", flag(s.hasStructuredData)], ["Sitemap", flag(s.hasSitemap)], ["Open to indexing", flag(s.indexable)], ["Images without text", `${s.imagesMissingAlt} of ${s.imagesTotal}`]]],
    ["Technical", [["HTTPS", flag(s.https)], ["Responsive viewport", flag(s.hasViewport)], ["Homepage response", `${(s.responseMs / 1000).toFixed(1)} s`], ["Lighthouse, mobile", s.pageSpeed ? `${s.pageSpeed.performance} of 100` : "Not collected"], ["Broken links", `${s.brokenLinks.length} of ${s.linksChecked} checked`], ["Technology", s.technologies.join(", ") || "Not recognised"]]],
  ];
  return <div className="space-y-5">
    <Panel><PanelHead title="What the website shows" note={<span className="flex flex-wrap items-center gap-2"><KindTag value="OBSERVED_FACT" /><ProvenanceTag value={b.website!.provenance} />Read {dateTime(b.website!.fetchedAt!)}</span>}><Button small icon={RefreshCw} busy={start.isPending || busy(b, "BUSINESS_RESEARCH")} onClick={() => start.mutate(true)}>Read again</Button></PanelHead>
      <div className="grid gap-x-10 px-5 pb-5 md:grid-cols-2">{groups.map(([t, rows]) => <div key={t} className="mt-4"><h3 className="mb-2 text-sm">{t}</h3><dl className="text-sm">{rows.map(([k, v]) => <Row key={k} k={k}>{v}</Row>)}</dl></div>)}</div></Panel>
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel><PanelHead title="Pages read" /><ul className="px-5 pb-4 text-sm">{s.pages.map((p) => <li key={p.url} className="border-t border-line py-2.5"><SourceLink url={p.url}>{p.url}</SourceLink></li>)}</ul></Panel>
      <Panel><PanelHead title="Limits of this research" />{s.limitations.length ? <ul className="px-5 pb-4 text-sm text-soft">{s.limitations.map((l) => <li key={l} className="border-t border-line py-2.5">{l}</li>)}</ul> : <p className="px-5 pb-5 text-sm text-muted">None recorded.</p>}</Panel>
    </div>
  </div>;
}

function CompetitorsTab({ b }: P) {
  const [adding, setAdding] = useState<{ name: string; url: string; basis: string } | null>(null);
  const tips = useQuery({ queryKey: ["suggestions", b.id], queryFn: () => api<{ name: string; url: string; basis: string }[]>(`/businesses/${b.id}/competitor-suggestions`) });
  const add = useWrite((d: object) => api(`/businesses/${b.id}/competitors`, { method: "POST", body: d }), { quiet: true, success: "Competitor added", onSuccess: () => setAdding(null) });
  const remove = useWrite((id: string) => api(`/competitors/${id}`, { method: "DELETE" }), { success: "Competitor removed" });
  const run = useWrite((force: boolean) => api(`/businesses/${b.id}/comparison`, { method: "POST", body: { force } }), { success: "Comparison started" });
  const running = busy(b, "COMPETITOR_ANALYSIS");
  const open = (x = { name: "", url: "", basis: "" }) => setAdding(x);
  return <div className="space-y-5">
    <Panel><PanelHead title="Competitors" note="You decide who counts as a competitor. Up to four can be compared."><Button small icon={Plus} disabled={b.competitors.length >= 4} onClick={() => open()}>Add competitor</Button><Button small variant="primary" busy={run.isPending || running} disabled={!b.competitors.length || !b.website} onClick={() => run.mutate(!!b.comparison)}>{running ? "Comparing" : b.comparison ? "Compare again" : "Compare"}</Button></PanelHead>
      {b.competitors.length > 0 && <ul className="px-5 pb-2 text-sm">{b.competitors.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-2.5"><span className="font-medium">{c.name}</span><SourceLink url={c.url} /><span className="min-w-0 flex-1 basis-48 text-muted">{c.fetchError ? <span className="text-bad">{c.fetchError}</span> : c.basis}</span><IconButton label={`Remove ${c.name}`} icon={Trash2} onClick={() => remove.mutate(c.id)} /></li>)}</ul>}
      {!!tips.data?.length && <p className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3 text-sm text-muted">Same industry in your records:{tips.data.map((t) => <Button key={t.url} small variant="quiet" icon={Plus} onClick={() => open(t)}>{t.name}</Button>)}</p>}
      {!b.competitors.length && <Empty title="No competitors yet">Add a company that customers would compare with {b.name}.</Empty>}</Panel>
    {b.comparison && <Panel className="overflow-hidden"><PanelHead title={`${b.name} compared`} /><Comparison c={b.comparison} /></Panel>}
    {adding && <Dialog title="Add a competitor" onClose={() => setAdding(null)}><DialogForm submit="Add competitor" busy={add.isPending} error={add.error} onClose={() => setAdding(null)} onSubmit={(d) => add.mutate(d)}><Field label="Name">{(p) => <Input {...p} name="name" required autoFocus defaultValue={adding.name} />}</Field><Field label="Website">{(p) => <Input {...p} name="url" required placeholder="example.com" defaultValue={adding.url} />}</Field><Field label="Why they compete">{(p) => <Input {...p} name="basis" required placeholder="Same services in the same city" defaultValue={adding.basis} />}</Field></DialogForm></Dialog>}
  </div>;
}

function PeopleTab({ b }: P) {
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  const { data: sources } = useSources();
  const hunter = sources?.find((s) => s.key === "HUNTER")?.state === "READY";
  const find = useWrite(() => api<{ found: number }>(`/businesses/${b.id}/people/find`, { method: "POST" }), { onSuccess: (r) => toast(r.found ? `${plural(r.found, "contact")} found. Confirm each one before you write.` : "Hunter has no published senior contacts for this company.") });
  const linkedIn = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${b.name} ${b.recommendation?.relevantRole ?? "founder"}`)}`;
  return <Panel><PanelHead title="Decision makers" note={b.recommendation ? `Best first contact: ${b.recommendation.relevantRole.toLowerCase()}. ${b.recommendation.roleReason}` : "Public, professional details only."}><SourceLink url={linkedIn}>Search LinkedIn</SourceLink>{hunter && b.website && <Button small icon={Search} busy={find.isPending} title="Uses Hunter credits" onClick={() => find.mutate()}>Find contacts</Button>}<Button small icon={Plus} onClick={() => setAdding(true)}>Add person</Button></PanelHead>{b.decisionMakers.length ? <div className="divide-y divide-line border-t border-line">{b.decisionMakers.map((d) => <PersonCard key={d.id} d={d} />)}</div> : <Empty title="Nobody identified yet">Start with the company's team page or a professional profile you can link to.</Empty>}{adding && <PersonForm businessId={b.id} onClose={() => setAdding(false)} />}</Panel>;
}

function EvidenceTab({ b }: P) {
  const [adding, setAdding] = useState(false);
  return <div className="space-y-5">
    <Panel><PanelHead title="Discovery sources"><Button small icon={Plus} onClick={() => setAdding(true)}>Add source</Button></PanelHead><ul>{b.discoveries.map((d) => <li key={d.id} className="border-t border-line px-5 py-4 text-sm"><div className="flex flex-wrap items-center gap-x-4 gap-y-1.5"><TypeMark value={d.opportunityType} /><SourceLink url={d.sourceUrl}>{SOURCE_LABEL[d.source]}</SourceLink><ProvenanceTag value={d.provenance} />{d.requestedService && <ServiceTag value={d.requestedService} long />}<span className="text-muted sm:ml-auto">{dateTime(d.discoveredAt)}</span></div><p className="mt-2 max-w-[80ch] leading-relaxed">{d.evidenceText}</p><p className="mt-1.5 text-muted">{d.classification}. {d.reliability[0]}{d.reliability.slice(1).toLowerCase()} source reliability.</p></li>)}</ul></Panel>
    <Panel><PanelHead title="Collected evidence" note="Facts read from public pages, each with its address and time" />{b.evidence.length ? <ul>{b.evidence.map((e) => <li key={e.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line px-5 py-3 text-sm"><span className="min-w-0 flex-1 basis-80">{e.statement}</span><SourceLink url={e.sourceUrl} /><span className="text-muted">{dateTime(e.collectedAt)}</span></li>)}</ul> : <ResearchPrompt b={b} title="No evidence collected yet" />}</Panel>
    <div className="grid items-start gap-5 lg:grid-cols-2"><Panel><PanelHead title="Research history" />{b.jobs.length ? <ul>{b.jobs.map((j) => <li key={j.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-5 py-3 text-sm"><JobTag value={j.status} /><span className="min-w-0 flex-1">{j.error ?? j.resultSummary ?? j.title}</span><span className="text-muted">{ago(j.createdAt)}</span></li>)}</ul> : <p className="px-5 pb-5 text-sm text-muted">No research has been run.</p>}</Panel>
      <Panel><PanelHead title="Activity" /><ul>{b.activity.map((a) => <li key={a.id} className="flex flex-wrap justify-between gap-x-4 border-t border-line px-5 py-3 text-sm"><span>{a.message}</span><span className="text-muted">{a.user && `${a.user}, `}{ago(a.createdAt)}</span></li>)}</ul></Panel></div>
    {adding && <AddSource businessId={b.id} onClose={() => setAdding(false)} />}
  </div>;
}

function EditDialog({ b, onClose }: P & { onClose: () => void }) {
  const save = useWrite((d: Record<string, string>) => api(`/businesses/${b.id}`, { method: "PATCH", body: { ...d, estimatedValue: d.estimatedValue ? Number(d.estimatedValue) : null } }), { quiet: true, success: "Details saved, score recalculated", onSuccess: onClose });
  return <Dialog wide title="Edit details" onClose={onClose}><DialogForm submit="Save details" busy={save.isPending} error={save.error} onClose={onClose} onSubmit={(d) => save.mutate(d)}>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Business name">{(p) => <Input {...p} name="name" required defaultValue={b.name} />}</Field><Field label="Website" hint="Changing this removes findings from the old site.">{(p) => <Input {...p} name="website" defaultValue={b.website?.url ?? ""} />}</Field><Field label="Industry">{(p) => <IndustryInput {...p} name="industry" defaultValue={b.industry ?? ""} />}</Field><Field label="City">{(p) => <Input {...p} name="city" defaultValue={b.city ?? ""} />}</Field><Field label="Country">{(p) => <Input {...p} name="country" defaultValue={b.country ?? ""} />}</Field><Field label="Company size">{(p) => <Select {...p} name="size" defaultValue={b.size} options={toOptions(COMPANY_SIZE_LABEL)} />}</Field><Field label="Potential client value (₹)" hint="Your own estimate of a first project.">{(p) => <Input {...p} name="estimatedValue" type="number" min={0} step={1} defaultValue={b.estimatedValue ?? ""} />}</Field><Field label="Basis for the estimate">{(p) => <Input {...p} name="estimatedValueNote" defaultValue={b.estimatedValueNote ?? ""} />}</Field></div>
    <Field label="Summary">{(p) => <Textarea {...p} name="summary" defaultValue={b.summary ?? ""} />}</Field></DialogForm></Dialog>;
}

export default function Business() {
  const { id = "", tab = "" } = useParams();
  const { data: b, error, refetch } = useBusiness(id);
  const { data: me } = useMe();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const status = useWrite((s: string) => api(`/businesses/${id}`, { method: "PATCH", body: { status: s } }), { success: "Status updated" });
  const remove = useWrite(() => api(`/businesses/${id}`, { method: "DELETE" }), { success: "Business deleted", keys: [["overview"], ["businesses"]], onSuccess: () => navigate("/opportunities") });
  const start = useWrite((force: boolean) => api(`/businesses/${id}/research`, { method: "POST", body: { force } }), { success: "Research started" });
  useTitle(b?.name ?? "Business");
  const back = <Link to="/opportunities" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" strokeWidth={1.75} />All opportunities</Link>;
  if (error && !b) return <>{back}<Panel><ErrorState error={error} retry={() => void refetch()} /></Panel></>;
  if (!b) return <>{back}<Skeleton className="mb-6 h-24 rounded-lg" /><Panel><SkeletonRows /></Panel></>;
  const running = busy(b, "BUSINESS_RESEARCH");
  const counts: Record<string, number> = { leakage: b.findings.filter((f) => f.status !== "DISMISSED").length, people: b.decisionMakers.length, competitors: b.competitors.length };
  return <>{back}
    <header className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
      <div className="min-w-0 flex-1 basis-96"><h1 className="text-3xl">{b.name}</h1><p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted"><span>{place(b)}</span>{b.website && <SourceLink url={b.website.url} />}<TypeMark value={b.opportunityType} /></p>{b.summary && <p className="mt-3 max-w-[70ch] leading-relaxed text-soft">{b.summary}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-2"><Select aria-label="Status" className="w-44" value={b.status} options={toOptions(PIPELINE_STATUS_LABEL)} onChange={(e) => status.mutate(e.target.value)} />{b.website && <Button variant="primary" icon={RefreshCw} busy={running || start.isPending} onClick={() => start.mutate(!!b.lastResearchedAt)}>{running ? "Researching" : b.lastResearchedAt ? "Research again" : "Start research"}</Button>}<Button icon={Pencil} onClick={() => setDialog("edit")}>Edit details</Button>{me?.role === "ADMIN" && <IconButton label="Delete business" icon={Trash2} onClick={() => setDialog("delete")} />}</div></div>
      <div className="w-full sm:w-72"><div className="flex items-baseline justify-between"><span className="text-[2.75rem] leading-none font-medium tracking-[-0.04em]">{b.score}</span><span className="text-sm text-soft">{BAND_LABEL[b.band]}</span></div><ScoreStrip components={b.components} className="mt-3 h-2.5" /><p className="mt-2 text-sm text-muted">Evidence score out of 100, in eight parts. {b.lastResearchedAt ? `Researched ${ago(b.lastResearchedAt)}.` : "Not researched yet."}</p></div>
    </header>
    <nav aria-label="Research sections" className="mt-7 mb-5 flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none]">{TABS.map(([k, l]) => <NavLink key={k} to={`/opportunities/${b.id}${k && `/${k}`}`} end className={({ isActive }) => cx("relative shrink-0 pb-3 text-sm transition-colors", isActive ? "font-medium text-ink" : "text-muted hover:text-ink")}>{({ isActive }) => <>{l}{!!counts[k] && <span className="figures ml-1.5 text-muted">{counts[k]}</span>}{isActive && <motion.span layoutId="tab" className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" transition={{ duration: 0.18 }} />}</>}</NavLink>)}</nav>
    {tab === "research" ? <ResearchTab b={b} /> : tab === "competitors" ? <CompetitorsTab b={b} /> : tab === "people" ? <PeopleTab b={b} /> : tab === "evidence" ? <EvidenceTab b={b} /> : tab === "outreach" ? <Outreach b={b} />
      : tab === "leakage" ? <Panel>{b.findings.length ? <><PanelHead title="Revenue opportunities" note={`${plural(b.findings.length, "finding")}, strongest first. Validate each one before you use it in outreach.`} /><div className="divide-y divide-line border-t border-line">{b.findings.map((f) => <FindingCard key={f.id} f={f} />)}</div></> : b.lastResearchedAt ? <Empty title="No problems found">None of the rules matched the pages that were read.</Empty> : <ResearchPrompt b={b} title="No findings yet" />}</Panel>
      : tab === "solution" ? <Panel>{b.recommendation ? <><PanelHead title="Solution recommendation" /><div className="px-5 pb-6"><Recommendation r={b.recommendation} /></div></> : <ResearchPrompt b={b} title="No recommendation yet" />}</Panel>
      : <OverviewTab b={b} />}
    {dialog === "edit" && <EditDialog b={b} onClose={() => setDialog(null)} />}
    {dialog === "delete" && <Dialog title={`Delete ${b.name}?`} note="Its research, people and sources are deleted too. This can't be undone." onClose={() => setDialog(null)}><DialogForm danger submit="Delete business" busy={remove.isPending} onClose={() => setDialog(null)} onSubmit={() => remove.mutate()} /></Dialog>}
  </>;
}
