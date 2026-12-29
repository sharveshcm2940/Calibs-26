import { BAND_LABEL, CONTACT_STATUS_LABEL, EVIDENCE_KIND_LABEL, JOB_STATUS_LABEL, LEVEL_LABEL, OPPORTUNITY_TYPE_LABEL, PROVENANCE_LABEL, SCORE_COMPONENTS, SERVICE_LABEL, SERVICE_SHORT, type ContactStatus, type EvidenceKind, type JobStatus, type Level, type OpportunityType, type Provenance, type ScoreBand, type ServiceKey } from "@onesash/shared";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { cx, host } from "../../lib/format";
import { Tag, type Tone } from "../ui/core";

const PROV: Record<Provenance, Tone> = { LIVE: "good", CACHED: "neutral", MANUAL: "outline", DEMO: "warn", AI_INFERENCE: "accent" };
export const ProvenanceTag = ({ value }: { value: Provenance }) => <Tag tone={PROV[value]}>{PROVENANCE_LABEL[value]}</Tag>;
export const KindTag = ({ value }: { value: EvidenceKind }) => <Tag tone={value === "OBSERVED_FACT" ? "outline" : "accent"}>{EVIDENCE_KIND_LABEL[value]}</Tag>;
export const ServiceTag = ({ value, long }: { value: ServiceKey; long?: boolean }) => <Tag title={SERVICE_LABEL[value]}>{long ? SERVICE_LABEL[value] : SERVICE_SHORT[value]}</Tag>;

export const TYPE_COLOR: Record<OpportunityType, string> = { EXISTING_DEMAND: "#ad5f3b", POTENTIAL_DEMAND: "#00809e", GROWTH_SIGNAL: "#b98720" };
export const TypeMark = ({ value }: { value: OpportunityType }) => <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-soft"><span aria-hidden className="size-2 rounded-[2px]" style={{ background: TYPE_COLOR[value] }} />{OPPORTUNITY_TYPE_LABEL[value]}</span>;

const JOB: Record<JobStatus, Tone> = { QUEUED: "neutral", RUNNING: "accent", SUCCEEDED: "good", FAILED: "bad", CANCELLED: "outline" };
export const JobTag = ({ value }: { value: JobStatus }) => <Tag tone={JOB[value]}>{value === "RUNNING" && <LoaderCircle className="size-3 animate-spin" />}{JOB_STATUS_LABEL[value]}</Tag>;
const CONTACT: Record<ContactStatus, Tone> = { UNVERIFIED: "neutral", INVALID_SYNTAX: "bad", DOMAIN_NOT_FOUND: "bad", NO_MAIL_SERVER: "bad", DOMAIN_ACCEPTS_MAIL: "warn", CONFIRMED: "good" };
export const ContactTag = ({ value }: { value: ContactStatus }) => <Tag tone={CONTACT[value]}>{CONTACT_STATUS_LABEL[value]}</Tag>;

export function LevelMark({ value, label }: { value: Level | null; label: string }) {
  const n = value ? { LOW: 1, MEDIUM: 2, HIGH: 3 }[value] : 0;
  return <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-soft"><span aria-hidden className="flex items-end gap-0.5">{[1, 2, 3].map((i) => <span key={i} className={cx("w-1 rounded-[1px]", i <= n ? "bg-ink" : "bg-line-strong")} style={{ height: 4 + i * 2 }} />)}</span>{value ? LEVEL_LABEL[value] : "Unknown"} {label}</span>;
}

/** The score drawn as its eight parts. Each part is as wide as the points it can give. */
export function ScoreStrip({ components, className }: { components: { key: string; points: number; maxPoints: number }[]; className?: string }) {
  const summary = SCORE_COMPONENTS.map((c) => `${c.label} ${components.find((x) => x.key === c.key)?.points ?? 0} of ${c.max}`).join(", ");
  return (
    <span role="img" aria-label={summary} title={summary.replaceAll(", ", "\n")} className={cx("flex h-1.5 gap-0.5", className)}>
      {SCORE_COMPONENTS.map((c) => { const p = components.find((x) => x.key === c.key)?.points ?? 0; return <span key={c.key} className="overflow-hidden rounded-[1px] bg-line" style={{ flexGrow: c.max, flexBasis: 0 }}><span className="block h-full bg-accent" style={{ width: `${(p / c.max) * 100}%` }} /></span>; })}
    </span>
  );
}
export function Score({ score, band, components, showBand }: { score: number; band: ScoreBand; components: { key: string; points: number; maxPoints: number }[]; showBand?: boolean }) {
  return <span className="block w-32"><span className="mb-1.5 flex items-baseline justify-between gap-2"><span className="figures text-base font-medium">{score}</span>{showBand && <span className="truncate text-xs text-muted">{BAND_LABEL[band]}</span>}</span><ScoreStrip components={components} /></span>;
}
export const SourceLink = ({ url, children, className }: { url: string; children?: React.ReactNode; className?: string }) => <a href={url} target="_blank" rel="noopener noreferrer nofollow" className={cx("inline-flex max-w-full items-center gap-0.5 text-sm text-accent-deep underline decoration-accent/30 underline-offset-3 hover:decoration-accent", className)}><span className="truncate">{children ?? host(url)}</span><ArrowUpRight aria-hidden className="size-3.5 shrink-0" /></a>;
