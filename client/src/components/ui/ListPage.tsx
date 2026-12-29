import type { Paged } from "@onesash/shared";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { cx } from "../../lib/format";
import { useMode } from "../../lib/mode";
import { DemoOffer } from "../business/DemoOffer";
import { Button, Empty, ErrorState, Pagination, Panel, SkeletonRows } from "./core";

/** Toolbar, loading, error, empty and paging states shared by the module lists. */
export function ListPanel<T>({ query, toolbar, children, empty, filtered, onClear, onPage }: { query: UseQueryResult<Paged<T>>; toolbar: ReactNode; children: (items: T[]) => ReactNode; empty: ReactNode; filtered: boolean; onClear: () => void; onPage: (p: number) => void }) {
  const { mode } = useMode();
  const d = query.data;
  return <Panel><div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3.5">{toolbar}</div>
    {query.error ? <ErrorState error={query.error} retry={() => void query.refetch()} /> : !d ? <SkeletonRows /> : d.items.length ? <div className={cx("transition-opacity", query.isPlaceholderData && "opacity-60")}>{children(d.items)}<Pagination {...d} onPage={onPage} /></div> : filtered ? <Empty title="Nothing matches these filters" action={<Button onClick={onClear}>Clear filters</Button>} /> : mode === "demo" ? <DemoOffer /> : empty}</Panel>;
}
