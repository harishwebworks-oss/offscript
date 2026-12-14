"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Field, Notice, TextInput } from "@/components/ui";

type Lookup = { email: string; workspace: string; status: "open" | "accepted" | "expired" } | { error: string };

export function AcceptInvite({ token }: { token: string }) {
  const [info, setInfo] = useState<Lookup | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch(`/api/invitations/accept?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => setInfo({ error: "Could not check this invitation. Check your connection and reload." }));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const res = await fetch("/api/invitations/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password, displayName: name }),
    });
    setPending(false);
    if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Could not accept the invitation.");
    else setDone(true);
  }

  if (!info) return <p className="text-ink-3">Checking your invitation…</p>;
  if ("error" in info) return <Notice tone="danger" title="Invitation not valid">{info.error}</Notice>;
  if (done || info.status === "accepted") {
    return (
      <>
        <h1 className="font-display text-3xl text-ink">You're in</h1>
        <p className="mt-2 text-ink-2">Your account for {info.email} is ready.</p>
        <Link href="/sign-in" className="mt-8 inline-flex h-10 items-center rounded-[var(--radius-md)] bg-accent px-4 font-medium text-accent-ink">
          Sign in
        </Link>
      </>
    );
  }
  if (info.status === "expired") return <Notice tone="warn" title="This invitation has expired">Ask the workspace owner for a new link.</Notice>;

  return (
    <>
      <h1 className="font-display text-3xl text-ink">Join {info.workspace}</h1>
      <p className="mt-2 text-ink-2">
        You were invited as <span className="text-ink">{info.email}</span>.
      </p>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-5">
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Field label="Your name" htmlFor="name">
          <TextInput id="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Choose a password" htmlFor="pw" hint="At least 12 characters.">
          <TextInput id="pw" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" pending={pending} disabled={!name || password.length < 12}>
          Create account and join
        </Button>
      </form>
    </>
  );
}
