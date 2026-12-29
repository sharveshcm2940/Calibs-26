import type { DataMode } from "@onesash/shared";
import { createContext, use, useCallback, useState, type ReactNode } from "react";

const Ctx = createContext<{ mode: DataMode; setMode: (m: DataMode) => void }>({ mode: "live", setMode: () => {} });
export const useMode = () => use(Ctx);
const KEY = "osi.mode";

export function ModeProvider({ children }: { children: ReactNode }) {
  const [mode, set] = useState<DataMode>(() => (localStorage.getItem(KEY) === "demo" ? "demo" : "live"));
  const setMode = useCallback((m: DataMode) => { localStorage.setItem(KEY, m); set(m); }, []);
  return <Ctx value={{ mode, setMode }}>{children}</Ctx>;
}
