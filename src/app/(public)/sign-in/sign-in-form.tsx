"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field, Notice, TextInput } from "@/components/ui";
import { createClient } from "@/lib/supabase/browser";

export function SignInForm({ url, anonKey, next, linkError }: { url: string; anonKey: string; next: string; linkError: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<"password" | "link" | null>(null);
  const [error, setError] = useState<string | null>(linkError ? "That sign-in link has expired or was already used. Request a new one." : null);
  const [sent, setSent] = useState(false);

  async function withPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending("password");
    const { error } = await createClient(url, anonKey).auth.signInWithPassword({ email: email.trim(), password });
    setPending(null);
    if (error) {
      setError(error.message === "Invalid login credentials" ? "Email or password is incorrect." : error.message);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  async function withLink() {
    setError(null);
    if (!email.includes("@")) {
      setError("Enter your email first.");
      return;
    }
    setPending("link");
    const { error } = await createClient(url, anonKey).auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setPending(null);
    // Same message whether or not the account exists, so the form can't be used to probe emails.
    if (error && !/not found|signups not allowed/i.test(error.message)) setError(error.message);
    else setSent(true);
  }

  if (sent) {
    return (
      <Notice tone="ok" title="Check your inbox">
        If {email} has an OFFSCRIPT account, a sign-in link is on its way. It works once and expires within an hour.
      </Notice>
    );
  }

  return (
    <form onSubmit={withPassword} className="flex flex-col gap-5" noValidate>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Field label="Email" htmlFor="email">
        <TextInput id="email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password" htmlFor="password">
        <TextInput id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button type="submit" variant="primary" pending={pending === "password"} disabled={!email || !password}>
        Sign in
      </Button>
      <div className="flex items-center gap-3 text-sm text-ink-3">
        <span className="h-px flex-1 bg-rule" />
        or
        <span className="h-px flex-1 bg-rule" />
      </div>
      <Button type="button" onClick={withLink} pending={pending === "link"}>
        Email me a sign-in link
      </Button>
    </form>
  );
}
