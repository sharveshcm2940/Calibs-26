import type { CellRating, ComparisonDto } from "@onesash/shared";
import { Circle, CircleCheck, CircleDashed, CircleDot } from "lucide-react";
import { cx, dateTime } from "../../lib/format";
import { KindTag, ProvenanceTag, ServiceTag, SourceLink } from "./marks";

const R: Record<CellRating, { icon: typeof Circle; label: string; cls: string }> = { strong: { icon: CircleCheck, label: "In place", cls: "text-good" }, partial: { icon: CircleDot, label: "Partly", cls: "text-warn" }, absent: { icon: Circle, label: "Not found", cls: "text-bad" }, unknown: { icon: CircleDashed, label: "Not rated", cls: "text-muted" } };

export function Comparison({ c }: { c: ComparisonDto }) {
  const { subjects, criteria, assessments } = c.result;
  const group = (type: "GAP" | "ADVANTAGE") => assessments.filter((a) => a.type === type);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pb-3 text-sm text-muted"><KindTag value="OBSERVED_FACT" />Read from each public website on {dateTime(c.createdAt)}<ProvenanceTag value={c.provenance} /></div>
      <div className="overflow-x-auto scroll-thin"><table className="w-full min-w-[44rem] text-sm">
        <thead className="border-y border-line bg-sunken"><tr><th className="w-48 px-5 py-3 text-left text-xs font-medium text-muted">Criteria</th>{subjects.map((s) => <th key={s.id} className={cx("px-4 py-3 text-left align-top font-medium", s.isProspect && "bg-accent-wash")}>{s.name}{s.isProspect && <span className="ml-1.5 text-xs font-normal text-accent-deep">Prospect</span>}<span className="block font-normal"><SourceLink url={s.url} /></span></th>)}</tr></thead>
        <tbody className="divide-y divide-line">{criteria.map((k) => <tr key={k.key}><th scope="row" className="px-5 py-3.5 text-left align-top font-medium">{k.label}</th>{subjects.map((s) => { const x = k.cells.find((y) => y.subjectId === s.id)!; const r = R[x.rating]; return <td key={s.id} className={cx("px-4 py-3.5 align-top", s.isProspect && "bg-accent-wash/45")}><span className={cx("flex items-center gap-1.5 font-medium", r.cls)}><r.icon className="size-3.5" strokeWidth={2} />{r.label}</span><span className="mt-1 block leading-relaxed text-soft">{x.observed}</span></td>; })}</tr>)}</tbody>
      </table></div>
      <div className="border-t border-line px-5 py-5"><div className="flex items-center gap-3"><h3 className="text-lg">Assessment</h3><KindTag value="RULE_ASSESSMENT" /></div>
        <div className="mt-4 grid gap-8 md:grid-cols-2">{(["GAP", "ADVANTAGE"] as const).map((t) => <div key={t}><h4 className="text-sm font-medium text-muted">{t === "GAP" ? "Digital gaps and opportunities" : "Competitive advantages"}</h4>{group(t).length ? <ul className="mt-2 divide-y divide-line">{group(t).map((a) => <li key={a.title} className="py-3 text-sm"><p className="font-medium">{a.title}</p><p className="mt-1 leading-relaxed text-soft">{a.detail}</p>{a.improvement && <p className="mt-1.5 leading-relaxed text-soft"><span className="text-muted">Improvement:</span> {a.improvement} {a.service && <ServiceTag value={a.service} />}</p>}</li>)}</ul> : <p className="mt-2 text-sm text-muted">{t === "GAP" ? "No gap was found on these criteria." : "The prospect is not ahead of every competitor on any criterion."}</p>}</div>)}</div></div>
    </>
  );
}
