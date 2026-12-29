import { BAND_LABEL, COMPANY_SIZE_LABEL, OPPORTUNITY_TYPE_LABEL, PIPELINE_STATUS_LABEL, SERVICE_LABEL, SOURCE_LABEL } from "@onesash/shared";
import { SlidersHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useBusinesses, useFacets } from "../../api/hooks";
import { cx, useFilters } from "../../lib/format";
import { useMode } from "../../lib/mode";
import { Button, Empty, ErrorState, Pagination, Panel, SearchInput, Select, SkeletonRows, toOptions } from "../ui/core";
import { BusinessTable } from "./BusinessTable";
import { DemoOffer } from "./DemoOffer";

const KEYS = ["q", "industry", "city", "service", "band", "type", "size", "source", "status", "researched"] as const;
const str = (xs: string[] = []) => xs.map((x) => ({ value: x, label: x }));

export function BusinessList({ view, defaultSort, empty }: { view: "discovery" | "score"; defaultSort: "score" | "recent"; empty: ReactNode }) {
  const { values, set, page } = useFilters();
  const { mode } = useMode();
  const facets = useFacets();
  const params = { ...Object.fromEntries(KEYS.map((k) => [k, values[k]])), sort: values.sort ?? defaultSort, page };
  const list = useBusinesses(params);
  const count = KEYS.filter((k) => k !== "q" && values[k]).length;
  const [more, setMore] = useState(count > 0);
  const pick = (k: string, empty: string, options: { value: string; label: string }[]) => <Select aria-label={empty} empty={empty} value={values[k] ?? ""} options={options} onChange={(e) => set({ [k]: e.target.value })} />;
  const filtered = count > 0 || !!values.q;
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2 px-5 py-3.5">
        <SearchInput value={values.q ?? ""} onChange={(q) => set({ q })} placeholder="Search name, place, domain or evidence" />
        <Select aria-label="Sort by" className="w-44" value={values.sort ?? defaultSort} onChange={(e) => set({ sort: e.target.value })} options={[{ value: "score", label: "Highest score" }, { value: "recent", label: "Newest first" }, { value: "confidence", label: "Best researched" }, { value: "value", label: "Highest value" }, { value: "name", label: "Name" }]} />
        <Button icon={SlidersHorizontal} aria-expanded={more} onClick={() => setMore(!more)}>Filters{count > 0 && <span className="figures text-accent-deep">{count}</span>}</Button>
      </div>
      {more && <div className="grid gap-2 border-t border-line bg-sunken px-5 py-3.5 sm:grid-cols-3 xl:grid-cols-5">
        {pick("industry", "Any industry", str(facets.data?.industries))}{pick("city", "Any city", str(facets.data?.cities))}{pick("service", "Any service", toOptions(SERVICE_LABEL))}{pick("type", "Any signal", toOptions(OPPORTUNITY_TYPE_LABEL))}{pick("band", "Any score band", toOptions(BAND_LABEL))}
        {pick("source", "Any source", toOptions(SOURCE_LABEL))}{pick("size", "Any company size", toOptions(COMPANY_SIZE_LABEL))}{pick("researched", "Any research state", [{ value: "yes", label: "Researched" }, { value: "no", label: "Not researched" }])}{pick("status", "All except archived", toOptions(PIPELINE_STATUS_LABEL))}
        {count > 0 && <Button variant="quiet" onClick={() => set(Object.fromEntries(KEYS.map((k) => [k, null])))}>Clear filters</Button>}
      </div>}
      {list.error ? <ErrorState error={list.error} retry={() => void list.refetch()} /> : !list.data ? <SkeletonRows /> : list.data.items.length ? <div className={cx("transition-opacity", list.isPlaceholderData && "opacity-60")}><BusinessTable rows={list.data.items} view={view} /><Pagination {...list.data} onPage={(p) => set({ page: p })} /></div>
        : <div className="border-t border-line">{filtered ? <Empty title="No businesses match these filters" action={<Button onClick={() => set(Object.fromEntries(KEYS.map((k) => [k, null])))}>Clear filters</Button>} /> : mode === "demo" ? <DemoOffer /> : empty}</div>}
    </Panel>
  );
}
