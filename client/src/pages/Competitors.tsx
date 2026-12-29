import { Link } from "react-router-dom";
import { useComparisons } from "../api/hooks";
import { place } from "../components/business/BusinessTable";
import { DemoLink } from "../components/business/DemoOffer";
import { ProvenanceTag } from "../components/business/marks";
import { ButtonLink, Empty, PageHead, SearchInput } from "../components/ui/core";
import { ListPanel } from "../components/ui/ListPage";
import { ago, plural, useFilters, useTitle } from "../lib/format";

export default function Competitors() {
  useTitle("Competitor Intelligence");
  const { values: v, set, page } = useFilters();
  const q = useComparisons({ q: v.q, page });
  return <><PageHead title="Competitor Intelligence" note="Compare a prospect's public website with up to four competitors that you choose." />
    <ListPanel query={q} filtered={!!v.q} onClear={() => set({ q: null })} onPage={(p) => set({ page: p })} toolbar={<SearchInput value={v.q ?? ""} onChange={(x) => set({ q: x })} placeholder="Search prospects" />}
      empty={<Empty title="No prospects with a website yet" action={<><ButtonLink to="/radar" variant="primary">Find opportunities</ButtonLink><DemoLink /></>}>Save a business that has a website, then add its competitors.</Empty>}>
      {(items) => <ul className="divide-y divide-line">{items.map((x) => <li key={x.business.id}><Link to={`/opportunities/${x.business.id}/competitors`} className="group flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 hover:bg-sunken"><span className="min-w-0 flex-1 basis-56"><span className="block truncate font-medium group-hover:text-accent-deep">{x.business.name}</span><span className="block text-sm text-muted">{place(x.business)}</span></span>
        {x.analysedAt ? <><span className="text-sm text-soft">{plural(x.competitors, "competitor")}</span><span className="text-sm text-soft">{plural(x.gaps, "gap")}, {plural(x.advantages, "advantage")}</span><span className="flex items-center gap-3 text-sm text-muted">{x.provenance && <ProvenanceTag value={x.provenance} />}{ago(x.analysedAt)}</span></> : <span className="text-sm text-muted">{x.competitors ? `${plural(x.competitors, "competitor")} added, not compared` : "No competitors added"}</span>}</Link></li>)}</ul>}
    </ListPanel></>;
}
