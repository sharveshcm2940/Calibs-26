import { api } from "../../api/client";
import { useDemoStatus, useMe, useWrite } from "../../api/hooks";
import { useMode } from "../../lib/mode";
import { Button, Empty } from "../ui/core";

export function useLoadDemo() {
  const { setMode } = useMode();
  return useWrite(() => api("/demo", { method: "POST" }), { success: "Demo workspace loaded", onSuccess: () => setMode("demo") });
}
/** Offers the demo workspace when a live view is empty. */
export function DemoLink() {
  const { data } = useDemoStatus();
  const { data: me } = useMe();
  const { setMode } = useMode();
  const load = useLoadDemo();
  if (!data || (!data.count && me?.role !== "ADMIN")) return null;
  return <Button busy={load.isPending} onClick={() => (data.count ? setMode("demo") : load.mutate())}>Open demo workspace</Button>;
}
export function DemoOffer() {
  const { data } = useDemoStatus();
  const { data: me } = useMe();
  const load = useLoadDemo();
  if (data?.count) return <Empty title="No demo records here" />;
  return <Empty title="The demo workspace is empty" action={me?.role === "ADMIN" && <Button variant="primary" busy={load.isPending} onClick={() => load.mutate()}>Load demo workspace</Button>}>{me?.role === "ADMIN" ? "Load a set of fictional businesses to see how each part works. They stay separate from live data." : "Ask an administrator to load the fictional demo records."}</Empty>;
}
