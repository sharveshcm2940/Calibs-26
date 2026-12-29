import type { UserDto } from "@onesash/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api } from "../api/client";
import { useMe } from "../api/hooks";
import { Button, Field, Input } from "../components/ui/core";
import { useTitle } from "../lib/format";

export function Login() {
  useTitle("Sign in");
  const me = useMe();
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/";
  if (me.data) return <Navigate to={from} replace />;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true); setError(null);
    try { client.setQueryData(["me"], await api<UserDto>("/auth/login", { method: "POST", body })); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      <div className="w-full max-w-sm">
        <svg viewBox="0 0 32 32" className="size-9" aria-hidden><rect width="32" height="32" rx="6" fill="#242521" /><path d="M8 24 24 8" stroke="#F6F5F1" strokeWidth="5" /><path d="M17 24 24 17" stroke="#A66B4F" strokeWidth="5" /></svg>
        <h1 className="mt-6 text-2xl">OneSash Intelligence</h1>
        <p className="mt-1.5 text-muted">Sign in to find and research your next clients.</p>
        <form onSubmit={submit} className="mt-8 space-y-4">
          <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="username" required autoFocus className="h-10" />}</Field>
          <Field label="Password">{(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required className="h-10" />}</Field>
          {error && <p role="alert" className="rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{error}</p>}
          <Button type="submit" variant="primary" busy={busy} className="h-10 w-full">Sign in</Button>
        </form>
        <p className="mt-6 text-sm text-muted">Accounts are created by an administrator.</p>
      </div>
    </main>
  );
}
