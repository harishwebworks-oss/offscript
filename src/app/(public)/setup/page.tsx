import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readPublicEnv } from "@/lib/env";
import { readServerEnv, setupChecklist } from "@/lib/env.server";
import { createServiceClient } from "@/lib/supabase/server";
import { OwnerSetupForm } from "./owner-setup-form";

export const metadata: Metadata = { title: "Setup" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const items = setupChecklist();
  const ready = readPublicEnv() && readServerEnv();

  if (!ready) {
    return (
      <>
        <h1 className="font-display text-3xl text-ink">Finish configuring this deployment</h1>
        <p className="mt-2 text-ink-2">
          Add these environment variables, then restart the server. <code className="font-mono text-sm">.env.example</code> and{" "}
          <code className="font-mono text-sm">docs/API_SETUP.md</code> explain where each value comes from.
        </p>
        <ul className="mt-8 divide-y divide-rule border-y border-rule">
          {items.map((i) => (
            <li key={i.key} className="flex items-start gap-3 py-3">
              <span
                className={`mt-1.5 size-2 shrink-0 rounded-full ${i.present ? "bg-ok" : "bg-warn"}`}
                aria-label={i.present ? "Set" : "Missing"}
                role="img"
              />
              <div className="min-w-0">
                <p className="font-mono text-[0.8rem] text-ink break-all">{i.key}</p>
                <p className="text-sm text-ink-3">{i.purpose}</p>
              </div>
            </li>
          ))}
        </ul>
      </>
    );
  }

  const admin = createServiceClient()!;
  const { count, error } = await admin.from("workspaces").select("id", { count: "exact", head: true });
  if (error) {
    return (
      <>
        <h1 className="font-display text-3xl text-ink">Database not ready</h1>
        <p className="mt-2 text-ink-2">
          Supabase answered, but the OFFSCRIPT tables are missing. Apply the migrations in <code className="font-mono text-sm">supabase/migrations</code>, then reload.
        </p>
        <p className="mt-4 font-mono text-xs text-ink-3">{error.message}</p>
      </>
    );
  }
  if ((count ?? 0) > 0) redirect("/sign-in");

  return (
    <>
      <h1 className="font-display text-3xl text-ink">Create the workspace</h1>
      <p className="mt-2 text-ink-2">This runs once. You become the owner, and everyone else joins by invitation.</p>
      <div className="mt-8">
        <OwnerSetupForm />
      </div>
    </>
  );
}
