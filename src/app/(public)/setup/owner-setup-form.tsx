"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field, Notice, TextInput } from "@/components/ui";

export function OwnerSetupForm() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "", displayName: "", workspaceName: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const res = await fetch("/api/bootstrap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setPending(false);
    if (!res.ok) {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Setup failed.");
      return;
    }
    router.replace("/sign-in");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Field label="Workspace name" htmlFor="ws" hint="Your team's name. You can change it later.">
        <TextInput id="ws" required value={form.workspaceName} onChange={set("workspaceName")} />
      </Field>
      <Field label="Your name" htmlFor="name">
        <TextInput id="name" autoComplete="name" required value={form.displayName} onChange={set("displayName")} />
      </Field>
      <Field label="Owner email" htmlFor="email" hint="Must match OFFSCRIPT_OWNER_EMAIL.">
        <TextInput id="email" type="email" autoComplete="email" required value={form.email} onChange={set("email")} />
      </Field>
      <Field label="Password" htmlFor="pw" hint="At least 12 characters.">
        <TextInput id="pw" type="password" autoComplete="new-password" minLength={12} required value={form.password} onChange={set("password")} />
      </Field>
      <Button type="submit" variant="primary" pending={pending}>
        Create workspace
      </Button>
    </form>
  );
}
