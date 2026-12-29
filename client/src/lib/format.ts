import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const compact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const money = (n: number) => compact.format(n);
export const moneyFull = (n: number) => full.format(n);
export const date = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const dateTime = (s: string) => new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
export function ago(s: string) {
  const sec = (new Date(s).getTime() - Date.now()) / 1000;
  const a = Math.abs(sec);
  if (a < 60) return "just now";
  if (a < 3600) return rtf.format(Math.round(sec / 60), "minute");
  if (a < 86400) return rtf.format(Math.round(sec / 3600), "hour");
  if (a < 86400 * 30) return rtf.format(Math.round(sec / 86400), "day");
  return date(s);
}
export const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

export function useTitle(t: string) { useEffect(() => { document.title = `${t} · OneSash Intelligence`; }, [t]); }
export function useDebounced<T>(v: T, ms = 250) {
  const [d, set] = useState(v);
  useEffect(() => { const t = setTimeout(() => set(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}
/** Filters live in the address bar, so a filtered view can be shared or reloaded. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(params) as Record<string, string | undefined>;
  const set = (patch: Record<string, string | number | null>) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (!("page" in patch)) next.delete("page");
    for (const [k, v] of Object.entries(patch)) if (v === null || v === "") next.delete(k); else next.set(k, String(v));
    return next;
  }, { replace: true });
  return { values, set, page: Number(values.page) || 1 };
}
