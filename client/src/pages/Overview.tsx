import { OPPORTUNITY_TYPE_LABEL, OPPORTUNITY_TYPES, type OpportunityType, type OverviewDto, type Slice } from "@onesash/shared";
import { Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useOverview } from "../api/hooks";
import { BusinessTable } from "../components/business/BusinessTable";
import { DemoLink, DemoOffer } from "../components/business/DemoOffer";
import { AddBusiness } from "../components/business/forms";
import { JobTag, Score, ServiceTag, TYPE_COLOR } from "../components/business/marks";
import { Button, ButtonLink, Empty, ErrorState, PageHead, Panel, PanelHead, Skeleton } from "../components/ui/core";
import { ago, cx, money, plural, useTitle } from "../lib/format";
import { useMode } from "../lib/mode";

const wk = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function Metric({ label, value, note, to }: { label: string; value: string; note: string; to: string }) {
  return <Link to={to} className="group block min-w-0 bg-surface px-5 py-4.5 transition-colors hover:bg-sunken"><span className="block text-sm text-muted">{label}</span><span className="mt-1.5 block text-3xl font-medium tracking-[-0.025em]">{value}</span><span className="mt-1 block text-sm text-muted">{note}</span></Link>;
}

function Trend({ data }: { data: OverviewDto["trend"] }) {
  const [table, setTable] = useState(false);
  const label = (k: OpportunityType) => OPPORTUNITY_TYPE_LABEL[k];
  return (
    <Panel className="lg:col-span-2">
      <PanelHead title="Discoveries by week" note="Businesses added in the past 12 weeks"><Button small variant="quiet" aria-pressed={table} onClick={() => setTable(!table)}>{table ? "Show chart" : "Show table"}</Button></PanelHead>
      <div className="px-5 pb-5">
        {table ? <div className="max-h-64 overflow-auto scroll-thin"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted"><th className="py-1.5 font-medium">Week of</th>{OPPORTUNITY_TYPES.map((t) => <th key={t} className="py-1.5 text-right font-medium">{label(t)}</th>)}</tr></thead><tbody className="figures divide-y divide-line">{data.map((d) => <tr key={d.week}><td className="py-1.5">{wk(d.week)}</td>{OPPORTUNITY_TYPES.map((t) => <td key={t} className="text-right">{d[t]}</td>)}</tr>)}</tbody></table></div> : <>
          <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-soft">{OPPORTUNITY_TYPES.map((t) => <li key={t} className="flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: TYPE_COLOR[t] }} />{label(t)}</li>)}</ul>
          <ResponsiveContainer width="100%" height={218}>
            <BarChart data={data} margin={{ top: 4, right: 0, left: -28, bottom: 0 }} barCategoryGap="38%" accessibilityLayer>
              <CartesianGrid vertical={false} stroke="#e8e6df" />
              <XAxis dataKey="week" tickFormatter={wk} tickLine={false} axisLine={{ stroke: "#d6d3c9" }} tick={{ fontSize: 12, fill: "#77776f" }} interval="preserveStartEnd" minTickGap={28} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#77776f" }} />
              <Tooltip cursor={{ fill: "#f6f5f1" }} isAnimationActive={false} content={({ active, payload }) => { const d = payload?.[0]?.payload as OverviewDto["trend"][number] | undefined; return active && d ? <div className="rounded-md border border-line-strong bg-surface px-3 py-2 text-sm"><p className="mb-1 font-medium">Week of {wk(d.week)}</p>{OPPORTUNITY_TYPES.map((t) => <p key={t} className="flex items-center gap-1.5 text-soft"><span className="size-2 rounded-[2px]" style={{ background: TYPE_COLOR[t] }} />{label(t)}<span className="figures ml-auto pl-4 text-ink">{d[t]}</span></p>)}</div> : null; }} />
              {OPPORTUNITY_TYPES.map((t) => <Bar key={t} dataKey={t} stackId="a" fill={TYPE_COLOR[t]} maxBarSize={22} stroke="#fff" strokeWidth={1.5} radius={2} isAnimationActive={false} />)}
            </BarChart>
          </ResponsiveContainer></>}
      </div>
    </Panel>
  );
}

function Distribution({ title, slices, param, note }: { title: string; slices: Slice[]; param: string; note?: string }) {
  const max = Math.max(1, ...slices.map((s) => s.count));
  return (
    <div className="min-w-0 bg-surface pb-4"><PanelHead title={title} note={note} />
      {slices.length ? <ul className="px-3">{slices.map((s) => {
        const row = <><span className="flex items-baseline justify-between gap-3 text-sm"><span className={cx("truncate", s.key ? "text-ink" : "text-muted")}>{s.label}</span><span className="figures text-soft">{s.count}</span></span><span className="mt-1.5 block h-1 rounded-[1px] bg-line"><span className="block h-full rounded-[1px] bg-accent" style={{ width: `${(s.count / max) * 100}%` }} /></span></>;
        return <li key={s.label}>{s.key && s.count > 0 ? <Link to={`/opportunities?${param}=${encodeURIComponent(s.key)}`} className="block rounded-md px-2 py-2 hover:bg-sunken">{row}</Link> : <div className="px-2 py-2">{row}</div>}</li>;
      })}</ul> : <p className="px-5 text-sm text-muted">Nothing recorded yet.</p>}
    </div>
  );
}
const Split = ({ children, cols }: { children: ReactNode; cols: string }) => <div className={cx("grid gap-px overflow-hidden rounded-lg border border-line bg-line", cols)}>{children}</div>;

export default function Overview() {
  useTitle("Overview");
  const { data: d, error, refetch } = useOverview();
  const { mode } = useMode();
  const [adding, setAdding] = useState(false);
  const head = <PageHead title="Overview" note="What has been found, what is worth attention, and what is being researched."><Button icon={Plus} onClick={() => setAdding(true)}>Add business</Button><ButtonLink to="/radar" variant="primary">Find opportunities</ButtonLink></PageHead>;
  const dialog = adding && <AddBusiness onClose={() => setAdding(false)} />;
  if (error) return <>{head}<Panel><ErrorState error={error} retry={() => void refetch()} /></Panel>{dialog}</>;
  if (!d) return <>{head}<div className="space-y-5" role="status" aria-label="Loading"><Skeleton className="h-28 rounded-lg" /><div className="grid gap-5 lg:grid-cols-3"><Skeleton className="h-80 rounded-lg lg:col-span-2" /><Skeleton className="h-80 rounded-lg" /></div></div></>;
  if (!d.metrics.total) return <>{head}<Panel>{mode === "demo" ? <DemoOffer /> : <Empty title="No opportunities yet" action={<><ButtonLink to="/radar" variant="primary">Find opportunities</ButtonLink><DemoLink /></>}>Search a connected source, or add a business you already know. Figures and charts appear here once there is real data.</Empty>}</Panel>{dialog}</>;
  const m = d.metrics;
  return (
    <>{head}<div className="space-y-5">
      <Split cols="grid-cols-2 lg:grid-cols-5 [&>:last-child]:max-lg:col-span-2">
        <Metric label="Opportunities" value={String(m.total)} note="Discovered and active" to="/opportunities" />
        <Metric label="High potential" value={String(m.highPotential)} note="Score of 70 or more" to="/opportunities?sort=score" />
        <Metric label="Researched" value={String(m.researched)} note={`${m.total - m.researched} still to research`} to="/opportunities?researched=yes" />
        <Metric label="Decision makers" value={String(m.decisionMakers)} note="Confirmed by your team" to="/decision-makers" />
        <Metric label="Potential client value" value={m.valuedCount ? money(m.clientValue) : "Not set"} note={m.valuedCount ? `Your estimates for ${plural(m.valuedCount, "business", "businesses")}` : "Add estimates to a business"} to="/opportunities?sort=value" />
      </Split>
      <div className="grid gap-5 lg:grid-cols-3">
        <Trend data={d.trend} />
        <Panel><PanelHead title="Worth attention" note="Best scores not yet contacted" />
          {d.top.length ? <ul className="px-3 pb-3">{d.top.map((b) => <li key={b.id}><Link to={`/opportunities/${b.id}`} className="group flex items-center gap-4 rounded-md px-2 py-2.5 hover:bg-sunken"><span className="min-w-0 flex-1"><span className="block truncate font-medium group-hover:text-accent-deep">{b.name}</span><span className="mt-0.5 flex items-center gap-2 text-sm text-muted">{b.primaryService && <ServiceTag value={b.primaryService} />}<span className="truncate">{b.city}</span></span></span><Score score={b.score} band={b.band} components={b.components} /></Link></li>)}</ul> : <p className="px-5 pb-6 text-sm leading-relaxed text-muted">No active business scores 50 or more. Research the newest discoveries to add evidence.</p>}
        </Panel>
      </div>
      <Split cols="sm:grid-cols-2 xl:grid-cols-4"><Distribution title="By score" slices={d.byBand} param="band" /><Distribution title="By service" slices={d.byService} param="service" /><Distribution title="By industry" slices={d.byIndustry} param="industry" /><Distribution title="By location" slices={d.byCity} param="city" /></Split>
      <Panel className="overflow-hidden"><PanelHead title="Recent discoveries"><ButtonLink small variant="quiet" to="/opportunities?sort=recent">View all</ButtonLink></PanelHead><BusinessTable rows={d.recent} view="discovery" /></Panel>
      <Panel><PanelHead title="Research activity"><ButtonLink small variant="quiet" to="/history">View history</ButtonLink></PanelHead>
        {d.jobs.length ? <ul className="divide-y divide-line border-t border-line">{d.jobs.map((j) => <li key={j.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm"><span className="w-20"><JobTag value={j.status} /></span><span className="min-w-0 flex-1 basis-48 truncate">{j.title}</span><span className="text-muted">{j.error ?? j.resultSummary}</span><span className="ml-auto text-muted">{ago(j.createdAt)}</span></li>)}</ul> : <p className="px-5 pb-6 text-sm text-muted">No research has been started.</p>}
      </Panel>
    </div>{dialog}</>
  );
}
