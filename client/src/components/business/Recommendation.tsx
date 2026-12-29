import { SERVICE_LABEL, type RecommendationDto } from "@onesash/shared";
import { KindTag, LevelMark, ProvenanceTag, ServiceTag } from "./marks";

export function Recommendation({ r }: { r: RecommendationDto }) {
  const cell = (k: string, v: string) => <div><dt className="text-xs font-medium text-muted">{k}</dt><dd className="mt-1 leading-relaxed text-soft">{v}</dd></div>;
  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><h3 className="text-lg">{SERVICE_LABEL[r.primaryService]}</h3><KindTag value={r.kind} /><ProvenanceTag value={r.provenance} /></div>
      <dl className="mt-4 grid gap-x-10 gap-y-5 md:grid-cols-2">
        <div><dt className="flex flex-wrap items-center gap-x-3 text-xs font-medium text-muted">Problem or requirement <LevelMark value={r.problemConfidence} label="confidence" /></dt><dd className="mt-1 leading-relaxed text-soft">{r.problem}</dd></div>
        {cell("Why the service fits", r.whyItFits)}{cell("Suggested outreach angle", r.outreachAngle)}{cell(`Who to approach: ${r.relevantRole}`, r.roleReason)}
        <div><dt className="text-xs font-medium text-muted">Possible additional services</dt><dd className="mt-1 text-soft">{r.additionalServices.length ? <ul className="space-y-2">{r.additionalServices.map((a) => <li key={a.service} className="leading-relaxed"><ServiceTag value={a.service} long /> <span className="ml-1">{a.reason}</span></li>)}</ul> : "Not enough evidence to suggest another service."}</dd></div>
        <div className="rounded-md bg-accent-wash px-4 py-3"><dt className="text-xs font-medium text-accent-deep">Next action</dt><dd className="mt-1 leading-relaxed text-ink">{r.nextAction}</dd></div>
      </dl>
    </div>
  );
}
