import { JOB_STATUS_LABEL, JOB_TYPE_LABEL } from "@onesash/shared";
import { RotateCw, X } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useActivity, useJobs, useWrite } from "../api/hooks";
import { JobTag } from "../components/business/marks";
import { Button, ButtonLink, Empty, PageHead, Select, toOptions } from "../components/ui/core";
import { ListPanel } from "../components/ui/ListPage";
import { cx, dateTime, useFilters, useTitle } from "../lib/format";

const secs = (a: string, b: string) => { const s = Math.round((Date.parse(b) - Date.parse(a)) / 1000); return s < 1 ? "under 1 s" : s < 90 ? `${s} s` : `${Math.round(s / 60)} min`; };

function Jobs() {
  const { values: v, set, page } = useFilters();
  const q = useJobs({ type: v.type, status: v.status, page });
  const act = useWrite(({ id, a }: { id: string; a: "cancel" | "retry" }) => api(`/jobs/${id}/${a}`, { method: "POST" }), { success: "Research updated" });
  return <ListPanel query={q} filtered={!!(v.type || v.status)} onClear={() => set({ type: null, status: null })} onPage={(p) => set({ page: p })}
    toolbar={<><Select aria-label="Type" className="w-52" empty="Any type" value={v.type ?? ""} options={toOptions(JOB_TYPE_LABEL)} onChange={(e) => set({ type: e.target.value })} /><Select aria-label="Status" className="w-44" empty="Any status" value={v.status ?? ""} options={toOptions(JOB_STATUS_LABEL)} onChange={(e) => set({ status: e.target.value })} /></>}
    empty={<Empty title="No research yet" action={<ButtonLink to="/radar" variant="primary">Find opportunities</ButtonLink>}>Searches, website research, comparisons and contact checks are listed here with their results.</Empty>}>
    {(items) => <ul className="divide-y divide-line">{items.map((j) => { const to = j.type === "DISCOVERY" ? `/radar?search=${j.id}` : j.business ? `/opportunities/${j.business.id}` : null; return <li key={j.id} className="flex flex-wrap items-start gap-x-5 gap-y-1.5 px-5 py-3.5 text-sm"><span className="w-20 pt-px"><JobTag value={j.status} /></span><span className="min-w-0 flex-1 basis-64">{to ? <Link to={to} className="font-medium hover:text-accent-deep">{j.title}</Link> : <span className="font-medium">{j.title}</span>}<span className={cx("mt-0.5 block", j.error ? "text-bad" : "text-muted")}>{j.error ?? j.resultSummary ?? JOB_TYPE_LABEL[j.type]}{j.status === "QUEUED" && j.attempts > 0 && ` Attempt ${j.attempts} of ${j.maxAttempts}, waiting to try again.`}</span></span><span className="text-muted sm:text-right"><span className="block">{dateTime(j.createdAt)}</span>{j.startedAt && j.finishedAt && <span className="block">Took {secs(j.startedAt, j.finishedAt)}{j.requestedBy && `, by ${j.requestedBy}`}</span>}</span>
      {["QUEUED", "FAILED", "CANCELLED"].includes(j.status) && <span className="flex justify-end">{j.status === "QUEUED" && <Button small icon={X} onClick={() => act.mutate({ id: j.id, a: "cancel" })}>Cancel</Button>}{(j.status === "FAILED" || j.status === "CANCELLED") && <Button small icon={RotateCw} onClick={() => act.mutate({ id: j.id, a: "retry" })}>Run again</Button>}</span>}</li>; })}</ul>}
  </ListPanel>;
}
function Activity() {
  const { set, page } = useFilters();
  const q = useActivity({ page });
  return <ListPanel query={q} filtered={false} onClear={() => {}} onPage={(p) => set({ page: p })} toolbar={<p className="text-sm text-muted">Every change made by a person or a research job.</p>} empty={<Empty title="No activity yet" />}>
    {(items) => <ul className="divide-y divide-line">{items.map((a) => <li key={a.id} className="flex flex-wrap items-baseline gap-x-4 px-5 py-3 text-sm"><span className="min-w-0 flex-1 basis-64">{a.message}{a.business && !a.message.includes(a.business.name) && <>, <Link to={`/opportunities/${a.business.id}`} className="underline decoration-line-strong underline-offset-3 hover:decoration-accent">{a.business.name}</Link></>}</span><span className="text-muted">{a.user ?? "System"}</span><span className="text-muted">{dateTime(a.createdAt)}</span></li>)}</ul>}
  </ListPanel>;
}
export default function History() {
  useTitle("Research History");
  const { values, set } = useFilters();
  const view = values.view === "activity" ? "activity" : "jobs";
  return <><PageHead title="Research History"><div role="group" aria-label="View" className="flex gap-1">{([["jobs", "Research"], ["activity", "Activity"]] as const).map(([k, l]) => <Button key={k} aria-pressed={view === k} variant={view === k ? "secondary" : "quiet"} onClick={() => set({ view: k === "jobs" ? null : k, type: null, status: null })}>{l}</Button>)}</div></PageHead>{view === "jobs" ? <Jobs /> : <Activity />}</>;
}
