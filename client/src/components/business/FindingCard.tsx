import type { FindingDto } from "@onesash/shared";
import { FINDING_STATUS_LABEL } from "@onesash/shared";
import { Check, RotateCcw, X } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { useWrite } from "../../api/hooks";
import { cx, dateTime } from "../../lib/format";
import { Button, Tag } from "../ui/core";
import { KindTag, LevelMark, ProvenanceTag, ServiceTag, SourceLink } from "./marks";

export function FindingCard({ f }: { f: FindingDto }) {
  const set = useWrite((status: string) => api(`/findings/${f.id}`, { method: "PATCH", body: { status } }), { success: "Finding updated, score recalculated" });
  const e = f.evidence[0];
  return (
    <article className={cx("px-5 py-5", f.status === "DISMISSED" && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted">{f.business && <Link to={`/opportunities/${f.business.id}/leakage`} className="font-medium text-ink hover:text-accent-deep">{f.business.name}</Link>}<span>{f.category}</span><ServiceTag value={f.service} long /><Tag tone={f.status === "VALIDATED" ? "good" : f.status === "OPEN" ? "warn" : "neutral"}>{FINDING_STATUS_LABEL[f.status]}</Tag><span className="flex gap-4 sm:ml-auto"><LevelMark value={f.severity} label="severity" /><LevelMark value={f.confidence} label="confidence" /></span></div>
      <h3 className="mt-3 max-w-[70ch] text-lg leading-snug">{f.observation}</h3>
      {e && <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted"><KindTag value={e.kind} /><SourceLink url={e.sourceUrl} />{dateTime(e.collectedAt)}<ProvenanceTag value={f.provenance} /></p>}
      <dl className="mt-4 grid gap-x-8 gap-y-3 border-l-2 border-accent-wash pl-4 text-sm md:grid-cols-3">{[["Potential problem", f.problem], ["Possible impact", f.impact], ["Recommended improvement", f.improvement]].map(([k, v]) => <div key={k}><dt className="text-xs font-medium text-muted">{k}</dt><dd className="mt-1 leading-relaxed text-soft">{v}</dd></div>)}</dl>
      <div className="mt-4 flex flex-wrap items-center gap-2"><span className="mr-1"><KindTag value={f.kind} /></span>{f.status !== "VALIDATED" && <Button small icon={Check} disabled={set.isPending} onClick={() => set.mutate("VALIDATED")}>Mark as validated</Button>}{f.status !== "DISMISSED" && <Button small variant="quiet" icon={X} disabled={set.isPending} onClick={() => set.mutate("DISMISSED")}>Dismiss</Button>}{f.status !== "OPEN" && <Button small variant="quiet" icon={RotateCcw} disabled={set.isPending} onClick={() => set.mutate("OPEN")}>Reopen</Button>}</div>
    </article>
  );
}
