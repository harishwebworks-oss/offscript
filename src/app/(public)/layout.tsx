import type { ReactNode } from "react";
import { Wordmark } from "@/components/ui";

/** Frame for signed-out pages: brand line on the left, the task on the right. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <aside className="hidden lg:flex flex-col justify-between border-r border-rule bg-sunken px-14 py-12">
        <Wordmark />
        <div className="max-w-[30rem]">
          <p className="font-display text-[3.4rem] leading-[1.02] tracking-[-0.015em] text-ink">
            Beyond templates.
            <br />
            Built different.
          </p>
          <p className="mt-6 max-w-[26rem] text-lg leading-7 text-ink-2">
            Turn a rough idea into a prompt that holds up: questions that matter, requirements you approve, and checks you can see.
          </p>
        </div>
        <p className="text-sm text-ink-3">Private workspace. Access by invitation.</p>
      </aside>
      <main className="flex flex-col px-6 py-10 sm:px-12">
        <div className="lg:hidden mb-12">
          <Wordmark />
        </div>
        <div className="my-auto w-full max-w-[24rem]">{children}</div>
      </main>
    </div>
  );
}
