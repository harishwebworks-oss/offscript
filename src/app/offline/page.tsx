import type { Metadata } from "next";
import { Wordmark } from "@/components/ui";

export const metadata: Metadata = { title: "Offline" };
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <Wordmark />
      <h1 className="mt-10 font-display text-3xl text-ink">You're offline</h1>
      <p className="mt-3 text-ink-2">
        Prompt engineering needs a connection to reach the AI models. Anything you were typing in the Studio is saved on this device and will be there when you're back.
      </p>
      <a href="/studio" className="mt-8 inline-flex h-10 w-fit items-center rounded-[var(--radius-md)] border border-rule-strong px-4 font-medium text-ink">
        Try again
      </a>
    </main>
  );
}
