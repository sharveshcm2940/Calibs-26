import { LEVEL_LABEL, SERVICE_LABEL, FINDING_STATUS_LABEL } from "@onesash/shared";
import { useFindings } from "../api/hooks";
import { DemoLink } from "../components/business/DemoOffer";
import { FindingCard } from "../components/business/FindingCard";
import { ButtonLink, Empty, PageHead, SearchInput, Select, toOptions } from "../components/ui/core";
import { ListPanel } from "../components/ui/ListPage";
import { useFilters, useTitle } from "../lib/format";

export default function Leakage() {
  useTitle("Revenue Leakage");
  const { values: v, set, page } = useFilters();
  const q = useFindings({ q: v.q, service: v.service, confidence: v.confidence, category: v.category, status: v.status, page });
  const pick = (k: string, empty: string, options: { value: string; label: string }[]) => <Select aria-label={empty} className="w-44" empty={empty} value={v[k] ?? ""} options={options} onChange={(e) => set({ [k]: e.target.value })} />;
  return <><PageHead title="Revenue Leakage" note="Observed friction and possible inefficiencies on public websites. These are leads to validate, and none of them is a measured loss." />
    <ListPanel query={q} filtered={!!(v.q || v.service || v.confidence || v.category || v.status)} onClear={() => set({ q: null, service: null, confidence: null, category: null, status: null })} onPage={(p) => set({ page: p })}
      toolbar={<><SearchInput value={v.q ?? ""} onChange={(x) => set({ q: x })} placeholder="Search findings or businesses" />{pick("category", "Any category", (q.data?.categories ?? []).map((c) => ({ value: c, label: c })))}{pick("service", "Any service", toOptions(SERVICE_LABEL))}{pick("confidence", "Any confidence", toOptions(LEVEL_LABEL))}{pick("status", "All except dismissed", toOptions(FINDING_STATUS_LABEL))}</>}
      empty={<Empty title="No findings yet" action={<><ButtonLink to="/opportunities" variant="primary">Choose a business</ButtonLink><DemoLink /></>}>Open a business with a website and start research. Its public pages are then checked against a fixed set of rules.</Empty>}>
      {(items) => <div className="divide-y divide-line">{items.map((f) => <FindingCard key={f.id} f={f} />)}</div>}
    </ListPanel></>;
}
