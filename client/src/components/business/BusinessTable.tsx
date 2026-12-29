import { SOURCE_LABEL, type BusinessRow } from "@onesash/shared";
import { Link } from "react-router-dom";
import { ago, money } from "../../lib/format";
import { ProvenanceTag, Score, ServiceTag, SourceLink, TypeMark } from "./marks";

const th = "px-3 py-2.5 text-left text-xs font-medium whitespace-nowrap text-muted first:pl-5 last:pr-5";
const td = "px-3 py-3.5 align-middle first:pl-5 last:pr-5";
export const place = (b: { industry: string | null; city: string | null }) => [b.industry, b.city].filter(Boolean).join(", ") || "Industry and city not set";

/** `discovery` puts the source and evidence first. `score` puts the assessment first. */
export function BusinessTable({ rows, view }: { rows: BusinessRow[]; view: "discovery" | "score" }) {
  const discovery = view === "discovery";
  return (
    <div className="relative overflow-x-auto scroll-thin">
      <table className="w-full min-w-[56rem] border-collapse text-sm">
        <thead className="border-y border-line bg-sunken"><tr><th className={th}>Business</th>{discovery ? <><th className={th}>Signal</th><th className={th}>Evidence</th><th className={th}>Source</th><th className={th}>Research</th></> : <><th className={th}>Signal</th><th className={th}>Recommended service</th><th className={th}>Client value</th><th className={th}>Research confidence</th></>}<th className={th}>Score</th></tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map((b) => (
            <tr key={b.id} className="group relative transition-colors hover:bg-sunken">
              <td className={`${td} max-w-72`}><Link to={`/opportunities/${b.id}`} className="block truncate text-base font-medium before:absolute before:inset-0 group-hover:text-accent-deep">{b.name}</Link><span className="block truncate text-muted">{place(b)}</span></td>
              <td className={td}><TypeMark value={b.opportunityType} /></td>
              {discovery ? <>
                <td className={`${td} max-w-80`}><p className="line-clamp-2 text-soft">{b.source?.evidence ?? "None recorded"}</p></td>
                <td className={td}>{b.source && <><span className="relative z-10 block"><SourceLink url={b.source.url}>{SOURCE_LABEL[b.source.key]}</SourceLink></span><span className="text-xs whitespace-nowrap text-muted">{b.source.reliability.toLowerCase()} reliability, {ago(b.source.discoveredAt)}</span></>}</td>
                <td className={td}><span className="mb-1 block whitespace-nowrap text-soft">{b.lastResearchedAt ? `Researched ${ago(b.lastResearchedAt)}` : "Not researched"}</span>{b.source && <ProvenanceTag value={b.source.provenance} />}</td>
              </> : <>
                <td className={td}>{b.primaryService ? <ServiceTag value={b.primaryService} long /> : <span className="text-muted">Not matched yet</span>}</td>
                <td className={`${td} figures`}>{b.estimatedValue ? money(b.estimatedValue) : <span className="text-muted">Not set</span>}</td>
                <td className={`${td} figures`}>{b.researchConfidence} of 100</td>
              </>}
              <td className={td}><Score score={b.score} band={b.band} components={b.components} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
