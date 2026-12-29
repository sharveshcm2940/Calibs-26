import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleAlert, X } from "lucide-react";
import { createContext, use, useCallback, useRef, useState, type ReactNode } from "react";

type Kind = "ok" | "error";
const Ctx = createContext<(message: string, kind?: Kind) => void>(() => {});
export const useToast = () => use(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; message: string; kind: Kind }[]>([]);
  const next = useRef(0);
  const close = useCallback((id: number) => setItems((x) => x.filter((t) => t.id !== id)), []);
  const push = useCallback((message: string, kind: Kind = "ok") => {
    const id = next.current++;
    setItems((x) => [...x.slice(-2), { id, message, kind }]);
    setTimeout(() => close(id), kind === "error" ? 8000 : 4000);
  }, [close]);
  return (
    <Ctx value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2" role="status" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-lg bg-ink py-2.5 pr-2 pl-3 text-sm text-canvas">
              {t.kind === "ok" ? <Check className="mt-0.5 size-4 shrink-0 text-[#9dc3aa]" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#e5a79d]" />}
              <span className="py-px">{t.message}</span>
              <button aria-label="Dismiss message" onClick={() => close(t.id)} className="rounded-sm p-1 text-canvas/60 hover:text-canvas"><X className="size-3.5" /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx>
  );
}
