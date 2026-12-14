import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readPublicEnv } from "@/lib/env";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const env = readPublicEnv();
  if (!env) redirect("/setup");
  const { next, error } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/studio";
  return (
    <>
      <h1 className="font-display text-3xl text-ink">Sign in</h1>
      <p className="mt-2 text-ink-2">Use the email your invitation was sent to.</p>
      <div className="mt-8">
        <SignInForm url={env.NEXT_PUBLIC_SUPABASE_URL} anonKey={env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY} next={safeNext} linkError={error === "link"} />
      </div>
    </>
  );
}
