import Link from "next/link";
import { Wordmark } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <Wordmark />
      <h1 className="mt-10 font-display text-3xl text-ink">Not found</h1>
      <p className="mt-3 text-ink-2">This page doesn't exist, or it belongs to someone else's private workspace.</p>
      <Link href="/studio" className="mt-8 inline-flex h-10 w-fit items-center rounded-[var(--radius-md)] border border-rule-strong px-4 font-medium text-ink">
        Go to the Studio
      </Link>
    </main>
  );
}
