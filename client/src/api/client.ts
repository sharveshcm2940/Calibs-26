export class ApiError extends Error {
  constructor(public status: number, message: string, public field?: string) { super(message); }
}

export async function api<T = void>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: init.method ?? "GET", credentials: "same-origin", headers: init.method && init.method !== "GET" ? { "content-type": "application/json" } : undefined, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  } catch {
    throw new ApiError(0, "The server can't be reached. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error?.message ?? "The server didn't respond as expected. Try again.", data?.error?.field);
  return data as T;
}

export function qs(params: Record<string, string | number | null | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== "") p.set(k, String(v));
  return `?${p}`;
}
