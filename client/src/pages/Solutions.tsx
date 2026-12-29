import { SERVICE_LABEL } from "@onesash/shared";
import { Link } from "react-router-dom";
import { useRecommendations } from "../api/hooks";
import { place } from "../components/business/BusinessTable";
import { DemoLink } from "../components/business/DemoOffer";
import { Score } from "../components/business/marks";
import { Recommendation } from "../components/business/Recommendation";
import { ButtonLink, Empty, PageHead, SearchInput, Select, toOptions } from "../components/ui/core";
import { ListPanel } from "../components/ui/ListPage";
import { useFilters, useTitle } from "../lib/format";

export default function Solutions() {
  useTitle("Solution Matching");
  const { values: v, set, page } = useFilters();
  const q = useRecommendations({ q: v.q, service: v.service, page, pageSize: 10 });
  return <><PageHead title="Solution Matching" note="One service leads each recommendation: the one with the strongest evidence behind it." />
    <ListPanel query={q} filtered={!!(v.q || v.service)} onClear={() => set({ q: null, service: null })} onPage={(p) => set({ page: p })}
      toolbar={<><SearchInput value={v.q ?? ""} onChange={(x) => set({ q: x })} placeholder="Search businesses" /><Select aria-label="Service" className="w-56" empty="Any service" value={v.service ?? ""} options={toOptions(SERVICE_LABEL)} onChange={(e) => set({ service: e.target.value })} /></>}
      empty={<Empty title="No recommendations yet" action={<><ButtonLink to="/opportunities" variant="primary">Choose a business</ButtonLink><DemoLink /></>}>A recommendation appears once a business has a stated requirement or at least one finding.</Empty>}>
      {(items) => <div className="divide-y divide-line">{items.map(({ business: b, recommendation: r }) => <article key={b.id} className="grid gap-x-8 gap-y-4 px-5 py-6 lg:grid-cols-[13rem_1fr]"><div><h2 className="text-lg"><Link to={`/opportunities/${b.id}/solution`} className="hover:text-accent-deep">{b.name}</Link></h2><p className="mt-0.5 mb-4 text-sm text-muted">{place(b)}</p><Score score={b.score} band={b.band} components={b.components} /></div><Recommendation r={r} /></article>)}</div>}
    </ListPanel></>;
}
