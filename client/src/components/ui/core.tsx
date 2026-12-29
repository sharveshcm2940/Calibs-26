import { ChevronDown, ChevronLeft, ChevronRight, LoaderCircle, Search, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cx } from "../../lib/format";

type Variant = "primary" | "secondary" | "quiet" | "danger";
const VARIANT: Record<Variant, string> = {
  primary: "bg-ink text-canvas hover:bg-[#3a3b35]",
  secondary: "border border-line-strong bg-surface text-ink hover:border-[#bfbbaf] hover:bg-sunken",
  quiet: "text-soft hover:bg-[#eceae3] hover:text-ink",
  danger: "border border-line-strong bg-surface text-bad hover:border-bad/40 hover:bg-bad-wash",
};
const button = (v: Variant, small?: boolean) => cx("inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-45", small ? "h-7 px-2.5 text-xs" : "h-9 px-3.5 text-sm", VARIANT[v]);

export function Button({ variant = "secondary", small, icon: Icon, busy, children, className, disabled, ...p }: ComponentProps<"button"> & { variant?: Variant; small?: boolean; icon?: LucideIcon; busy?: boolean }) {
  const size = small ? "size-3.5" : "size-4";
  return <button type="button" disabled={disabled || busy} className={cx(button(variant, small), className)} {...p}>{busy ? <LoaderCircle className={cx(size, "animate-spin")} /> : Icon && <Icon className={size} strokeWidth={1.75} />}{children}</button>;
}
export function ButtonLink({ to, variant = "secondary", small, icon: Icon, children }: { to: string; variant?: Variant; small?: boolean; icon?: LucideIcon; children: ReactNode }) {
  return <Link to={to} className={button(variant, small)}>{Icon && <Icon className={small ? "size-3.5" : "size-4"} strokeWidth={1.75} />}{children}</Link>;
}
export function IconButton({ label, icon: Icon, className, ...p }: ComponentProps<"button"> & { label: string; icon: LucideIcon }) {
  return <button type="button" aria-label={label} title={label} className={cx("inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-[#eceae3] hover:text-ink disabled:opacity-40", className)} {...p}><Icon className="size-4" strokeWidth={1.75} /></button>;
}

const control = "w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink transition-colors placeholder:text-muted/80 hover:border-[#bfbbaf] focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15";
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-soft">{label}</label>
      {children({ id, "aria-describedby": note ? `${id}-n` : undefined, "aria-invalid": error ? true : undefined })}
      {note && <p id={`${id}-n`} className={cx("mt-1.5 text-xs", error ? "text-bad" : "text-muted")}>{note}</p>}
    </div>
  );
}
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cx(control, "h-9", className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea rows={3} className={cx(control, "py-2 leading-relaxed", className)} {...p} />;
export function Select({ options, empty, className, ...p }: ComponentProps<"select"> & { options: { value: string; label: string }[]; empty?: string }) {
  return (
    <div className={cx("relative min-w-0", className)}>
      <select className={cx(control, "h-9 appearance-none truncate pr-8")} {...p}>{empty !== undefined && <option value="">{empty}</option>}{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted" />
    </div>
  );
}
export const toOptions = <K extends string>(labels: Record<K, string>) => (Object.entries(labels) as [K, string][]).map(([value, label]) => ({ value, label }));

/** Search box that updates the address bar after a short pause. */
export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [text, setText] = useState(value);
  const sent = useRef(value);
  useEffect(() => { if (value !== sent.current) { sent.current = value; setText(value); } }, [value]);
  useEffect(() => { const t = setTimeout(() => { if (text.trim() !== sent.current) { sent.current = text.trim(); onChange(sent.current); } }, 300); return () => clearTimeout(t); });
  return (
    <div className="relative min-w-0 flex-1 basis-56">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" strokeWidth={1.75} />
      <Input type="search" aria-label={placeholder} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} className="pl-8.5" />
    </div>
  );
}

const TONE = { neutral: "bg-[#f0eee8] text-soft", good: "bg-good-wash text-good", warn: "bg-warn-wash text-warn", bad: "bg-bad-wash text-bad", accent: "bg-accent-wash text-accent-deep", outline: "border border-line-strong text-soft" };
export type Tone = keyof typeof TONE;
export const Tag = ({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) => <span title={title} className={cx("inline-flex h-5 items-center gap-1 rounded-sm px-1.5 text-xs font-medium whitespace-nowrap", TONE[tone])}>{children}</span>;

export const Panel = ({ className, ...p }: ComponentProps<"section">) => <section className={cx("min-w-0 rounded-lg border border-line bg-surface", className)} {...p} />;
export function PanelHead({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-4.5 pb-3"><div className="min-w-0"><h2 className="text-lg">{title}</h2>{note && <p className="mt-0.5 text-sm text-muted">{note}</p>}</div>{children && <div className="flex items-center gap-2">{children}</div>}</div>;
}
export function PageHead({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return <header className="mb-6 flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><h1 className="text-2xl">{title}</h1>{note && <p className="mt-1.5 max-w-[68ch] text-muted">{note}</p>}</div>{children && <div className="flex flex-wrap items-center gap-2">{children}</div>}</header>;
}
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="px-6 py-12"><div className="mx-auto max-w-md text-center"><h3 className="text-base">{title}</h3>{children && <p className="mt-1.5 text-sm leading-relaxed text-muted">{children}</p>}{action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}</div></div>;
}
export const ErrorState = ({ error, retry }: { error: Error; retry: () => void }) => <Empty title="This couldn't be loaded" action={<Button onClick={retry}>Try again</Button>}>{error.message}</Empty>;
export const Skeleton = ({ className }: { className?: string }) => <div className={cx("animate-pulse rounded-sm bg-[#eceae3]", className)} />;
export const SkeletonRows = ({ rows = 6 }: { rows?: number }) => <div role="status" aria-label="Loading" className="divide-y divide-line">{Array.from({ length: rows }, (_, i) => <div key={i} className="flex items-center gap-6 px-5 py-4"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-1/5" /><Skeleton className="ml-auto h-3 w-24" /></div>)}</div>;

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (!total) return null;
  const from = (page - 1) * pageSize + 1;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between border-t border-line px-5 py-2.5 text-sm text-muted">
      <span className="figures">{Math.min(from, total)}–{Math.min(total, page * pageSize)} of {total.toLocaleString("en-IN")}</span>
      {pages > 1 && <span className="flex items-center gap-1"><IconButton label="Previous page" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)} /><span className="figures px-1">{page} / {pages}</span><IconButton label="Next page" icon={ChevronRight} disabled={page >= pages} onClick={() => onPage(page + 1)} /></span>}
    </nav>
  );
}

export function Dialog({ title, note, onClose, children, wide }: { title: string; note?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} className={cx("max-h-[88dvh] w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-line bg-surface p-0 text-ink", wide ? "max-w-2xl" : "max-w-lg")}>
      <div className="flex items-start justify-between gap-4 px-6 pt-5"><div><h2 id={id} className="text-xl">{title}</h2>{note && <p className="mt-1 text-sm text-muted">{note}</p>}</div><IconButton label="Close" icon={X} onClick={onClose} className="-mt-1 -mr-2" /></div>
      <div className="px-6 pt-5 pb-6">{children}</div>
    </dialog>
  );
}
/** Standard form body: fields, one error line, and the actions. */
export function DialogForm({ onSubmit, onClose, submit, busy, error, children, danger }: { onSubmit: (data: Record<string, string>) => void; onClose: () => void; submit: string; busy?: boolean; error?: Error | null; children?: ReactNode; danger?: boolean }) {
  const go = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); onSubmit(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>); };
  return <form onSubmit={go} className="space-y-4">{children}{error && <p role="alert" className="rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{error.message}</p>}<div className="flex justify-end gap-2 pt-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant={danger ? "danger" : "primary"} busy={busy}>{submit}</Button></div></form>;
}

/** Popover that closes on outside click, Escape or focus leaving it. */
export function Popover({ button: trigger, children, className }: { button: (p: { onClick: () => void; "aria-expanded": boolean; "aria-haspopup": "dialog" }) => ReactNode; children: (close: () => void) => ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); ref.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return <div ref={ref} className="relative">{trigger({ onClick: () => setOpen((o) => !o), "aria-expanded": open, "aria-haspopup": "dialog" })}{open && <div className={cx("absolute top-full right-0 z-30 mt-1.5 rounded-lg border border-line-strong bg-surface shadow-[0_8px_24px_-12px_rgb(36_37_33/0.25)]", className)}>{children(() => setOpen(false))}</div>}</div>;
}
