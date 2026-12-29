import { COMPANY_SIZE_LABEL, INDUSTRIES, parseDiscoveryQuery, SERVICE_LABEL, SOURCE_LABEL, type Candidate, type CompanySize, type SearchDto, type ServiceKey, type SourceKey } from "@onesash/shared";
import { ArrowLeft, Plus, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useSearch, useSources, useWrite } from "../api/hooks";
import { BusinessList } from "../components/business/BusinessList";
import { DemoLink } from "../components/business/DemoOffer";
import { AddBusiness } from "../components/business/forms";
import { ServiceTag, SourceLink, TypeMark } from "../components/business/marks";
import { Button, ButtonLink, Empty, ErrorState, Field, Input, PageHead, Panel, PanelHead, Select, SkeletonRows, Tag, toOptions } from "../components/ui/core";
import { ago, cx, plural, useFilters, useTitle } from "../lib/format";
import { useMode } from "../lib/mode";

const EXAMPLES = ["Construction companies in Chennai that may need project management automation", "Startups looking for SaaS development", "Businesses publicly requesting SEO services", "Manufacturers looking for inventory management software"];
const blank = { industry: "", location: "", service: "", size: "", keywords: "", problem: "", intent: "ANY" };

function Composer() {
  const sources = useSources();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [f, setF] = useState(blank);
  const [picked, setPicked] = useState<SourceKey[] | null>(null);
  const ready = sources.data?.filter((s) => s.searchable) ?? [];
  const chosen = picked ?? ready.map((s) => s.key);
  const read = (t: string) => { setText(t); const p = parseDiscoveryQuery(t); setF((x) => ({ ...x, industry: p.industry ?? "", location: p.location ?? "", service: p.service ?? "", intent: p.intent })); };
  const start = useWrite((body: object) => api<{ jobId: string }>("/discovery", { method: "POST", body }), { quiet: true, onSuccess: (r) => navigate(`/radar?search=${r.jobId}`) });
  const submit = (e: FormEvent) => { e.preventDefault(); start.mutate({ text, ...f, service: (f.service || null) as ServiceKey | null, size: (f.size || null) as CompanySize | null, sources: chosen }); };
  const field = (k: keyof typeof blank) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  return (
    <Panel>
      <form onSubmit={submit}>
        <div className="px-5 pt-5">
          <label htmlFor="q" className="text-lg font-medium">What are you looking for?</label>
          <div className="mt-3 flex gap-2"><Input id="q" value={text} onChange={(e) => read(e.target.value)} placeholder="Describe the businesses in one sentence" className="h-11 text-base" autoComplete="off" maxLength={300} /><Button type="submit" variant="primary" icon={Search} busy={start.isPending} disabled={!chosen.length} className="h-11">Search</Button></div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">{EXAMPLES.map((x) => <button type="button" key={x} onClick={() => read(x)} className="text-left text-muted underline decoration-line-strong underline-offset-3 hover:text-ink">{x}</button>)}</div>
          {start.error && <p role="alert" className="mt-3 rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{start.error.message}</p>}
        </div>
        <div className="mt-5 grid gap-4 border-t border-line px-5 py-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Industry">{(p) => <Select {...p} {...field("industry")} empty="Any" options={INDUSTRIES.map((i) => ({ value: i, label: i }))} />}</Field>
          <Field label="Location">{(p) => <Input {...p} {...field("location")} placeholder="City or district" />}</Field>
          <Field label="Required service">{(p) => <Select {...p} {...field("service")} empty="Any" options={toOptions(SERVICE_LABEL)} />}</Field>
          <Field label="Buying intent">{(p) => <Select {...p} {...field("intent")} options={[{ value: "ANY", label: "Any business" }, { value: "EXPRESSED", label: "Publicly asked for help" }]} />}</Field>
          <Field label="Business category or keywords">{(p) => <Input {...p} {...field("keywords")} placeholder="Interior fit-out" />}</Field>
          <Field label="Business problem">{(p) => <Input {...p} {...field("problem")} placeholder="Manual quotations" />}</Field>
          <Field label="Company size" hint="Only web search uses this. Other sources don't report size.">{(p) => <Select {...p} {...field("size")} empty="Any" options={toOptions(COMPANY_SIZE_LABEL).slice(1)} />}</Field>
        </div>
        <fieldset className="border-t border-line px-5 py-4"><legend className="sr-only">Sources to search</legend>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-sm"><span className="text-xs font-medium text-soft">Sources</span>
            {ready.map((s) => <label key={s.key} title={`${s.finds}. ${s.note}`} className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 accent-accent" checked={chosen.includes(s.key)} onChange={(e) => setPicked(e.target.checked ? [...chosen, s.key] : chosen.filter((k) => k !== s.key))} />{s.name}<span className="text-muted">{s.finds.toLowerCase()}</span></label>)}
            <Link to="/settings#sources" className="text-accent-deep underline decoration-accent/30 underline-offset-3 hover:decoration-accent">{sources.data ? `${sources.data.filter((s) => s.state === "NEEDS_CREDENTIALS").length} more need credentials` : "Manage sources"}</Link></div>
        </fieldset>
      </form>
    </Panel>
  );
}

function Results({ id }: { id: string }) {
  const search = useSearch(id);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const save = useWrite((ids: string[]) => api<{ saved: { created: boolean }[] }>(`/discovery/${id}/save`, { method: "POST", body: { ids } }), { success: "Saved to opportunities", onSuccess: () => setPicked(new Set()) });
  const cancel = useWrite(() => api(`/jobs/${id}/cancel`, { method: "POST" }));
  const back = <Link to="/radar" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" strokeWidth={1.75} />New search</Link>;
  if (search.error) return <>{back}<Panel><ErrorState error={search.error} retry={() => void search.refetch()} /></Panel></>;
  if (!search.data) return <>{back}<Panel><SkeletonRows /></Panel></>;
  const { job, result } = search.data as SearchDto;
  const waiting = job.status === "QUEUED" || job.status === "RUNNING";
  const items = [...(result?.candidates ?? [])].sort((a, b) => Number(b.opportunityType === "EXISTING_DEMAND") - Number(a.opportunityType === "EXISTING_DEMAND"));
  const open = items.filter((c) => !c.savedBusinessId);
  const toggle = (c: Candidate) => setPicked((s) => { const n = new Set(s); if (!n.delete(c.id)) n.add(c.id); return n; });
  return (
    <>{back}<Panel>
      <PanelHead title={job.title.replace(/^Search: /, "")} note={waiting ? "Searching. You can leave this page, and a notification will tell you when it is done." : result ? `${plural(items.length, "result")}, found ${ago(job.finishedAt!)}` : undefined}>
        {job.status === "QUEUED" && <Button small onClick={() => cancel.mutate()}>Cancel</Button>}
        {open.length > 0 && <><Button small variant="quiet" onClick={() => setPicked(picked.size === open.length ? new Set() : new Set(open.map((c) => c.id)))}>{picked.size === open.length ? "Clear selection" : "Select all"}</Button><Button small variant="primary" disabled={!picked.size} busy={save.isPending} onClick={() => save.mutate([...picked])}>Save {picked.size || ""} selected</Button></>}
      </PanelHead>
      {result && <ul className="flex flex-wrap gap-2 px-5 pb-4">{result.sources.map((s) => <li key={s.key} className="max-w-full">{s.status === "OK" ? <Tag>{SOURCE_LABEL[s.key]}: {s.count}</Tag> : <span className="text-sm text-bad">{SOURCE_LABEL[s.key]}: {s.message}</span>}</li>)}</ul>}
      {waiting ? <SkeletonRows rows={4} /> : job.status === "FAILED" ? <Empty title="The search didn't complete" action={<ButtonLink to="/radar">Change the search</ButtonLink>}>{job.error}</Empty> : !result ? <Empty title={job.status === "CANCELLED" ? "This search was cancelled" : "These results have expired"} action={<ButtonLink to="/radar">Start a new search</ButtonLink>} /> : !items.length ? <Empty title="Nothing matched" action={<ButtonLink to="/radar">Change the search</ButtonLink>}>Try a broader location, fewer keywords, or choose “Any business” for buying intent.</Empty>
        : <ul className="divide-y divide-line border-t border-line">{items.map((c) => (
          <li key={c.id} className={cx("flex gap-3.5 px-5 py-4", picked.has(c.id) && "bg-accent-wash/50")}>
            <input type="checkbox" aria-label={`Select ${c.name}`} disabled={!!c.savedBusinessId} checked={picked.has(c.id)} onChange={() => toggle(c)} className="mt-1 size-4 shrink-0 accent-accent disabled:opacity-40" />
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h3 className="text-base">{c.name}</h3>{c.savedBusinessId && <Link to={`/opportunities/${c.savedBusinessId}`} className="text-sm text-good underline underline-offset-3">Saved, open record</Link>}</div>
              <p className="mt-1 max-w-[80ch] text-sm leading-relaxed text-soft">{c.evidence}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted"><TypeMark value={c.opportunityType} />{c.requestedService && <ServiceTag value={c.requestedService} />}<SourceLink url={c.sourceUrl}>{SOURCE_LABEL[c.source]}</SourceLink>{c.website && <SourceLink url={c.website} />}{c.publishedAt && !Number.isNaN(Date.parse(c.publishedAt)) && <span>{ago(c.publishedAt)}</span>}<span>{c.classification}</span></div></div>
          </li>))}</ul>}
      {result?.sources.some((s) => s.key === "OPENSTREETMAP" && s.count) && <p className="border-t border-line px-5 py-3 text-xs text-muted">Listing data © OpenStreetMap contributors, available under the Open Database License.</p>}
    </Panel></>
  );
}

export default function Radar() {
  useTitle("Opportunity Radar");
  const { values } = useFilters();
  const { mode, setMode } = useMode();
  const [adding, setAdding] = useState(false);
  return (
    <><PageHead title="Opportunity Radar" note="Search permitted public sources, review what they return, and save only what is worth researching."><Button icon={Plus} onClick={() => setAdding(true)}>Add from a link</Button></PageHead>
      {values.search ? <Results key={values.search} id={values.search} /> : <div className="space-y-5">
        {mode === "demo" ? <Panel><Empty title="Searching is off in the demo" action={<Button variant="primary" onClick={() => setMode("live")}>Switch to live data</Button>}>Searches contact real sources, so they run in the live workspace only.</Empty></Panel> : <Composer />}
        <h2 className="pt-3 text-xl">Saved discoveries</h2>
        <BusinessList view="discovery" defaultSort="recent" empty={<Empty title="Nothing saved yet" action={<DemoLink />}>Run a search above and save the results you want to research.</Empty>} />
      </div>}
      {adding && <AddBusiness onClose={() => setAdding(false)} />}</>
  );
}
