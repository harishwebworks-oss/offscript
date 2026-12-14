"use client";
import { Button, Notice } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-6 py-16">
      <Notice tone="danger" title="This page couldn't load" action={<Button size="sm" onClick={reset}>Try again</Button>}>
        {error.message || "An unexpected error occurred."}
        {error.digest ? <span className="block mt-1 font-mono text-xs text-ink-3">Reference {error.digest}</span> : null}
      </Notice>
    </div>
  );
}
