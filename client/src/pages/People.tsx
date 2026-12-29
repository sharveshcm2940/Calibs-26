import { usePeople } from "../api/hooks";
import { DemoLink } from "../components/business/DemoOffer";
import { PersonCard } from "../components/business/PersonCard";
import { ButtonLink, Empty, PageHead, SearchInput, Select } from "../components/ui/core";
import { ListPanel } from "../components/ui/ListPage";
import { useFilters, useTitle } from "../lib/format";
import { useMode } from "../lib/mode";

export default function People() {
  useTitle("Decision Makers");
  const { mode } = useMode();
  const { values: v, set, page } = useFilters();
  const q = usePeople({ q: v.q, confirmed: v.confirmed, page });
  return <><PageHead title="Decision Makers" note="Public, professional details only. Names found on a website stay unconfirmed until someone on your team checks them." />
    <ListPanel query={q} filtered={!!(v.q || v.confirmed)} onClear={() => set({ q: null, confirmed: null })} onPage={(p) => set({ page: p })}
      toolbar={<><SearchInput value={v.q ?? ""} onChange={(x) => set({ q: x })} placeholder="Search name, role or business" /><Select aria-label="Confirmation" className="w-48" empty="Confirmed or not" value={v.confirmed ?? ""} onChange={(e) => set({ confirmed: e.target.value })} options={[{ value: "yes", label: "Confirmed" }, { value: "no", label: "Needs confirmation" }]} /></>}
      empty={<Empty title="Nobody identified yet" action={<><ButtonLink to="/opportunities" variant="primary">Choose a business</ButtonLink><DemoLink /></>}>Research picks up names and roles published on a company's own site. You can also add people from a public source.</Empty>}>
      {(items) => <div className="divide-y divide-line">{items.map((d) => <PersonCard key={d.id} d={d} showBusiness demo={mode === "demo"} />)}</div>}
    </ListPanel></>;
}
