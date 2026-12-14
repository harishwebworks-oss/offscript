"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LocalTime } from "@/components/local-time";
import { Badge, Button, cx, Field, Notice, TextArea, TextInput } from "@/components/ui";
import { api } from "@/lib/api-client";

export type SettingsData = {
  viewer: { userId: string; email: string; displayName: string; role: "owner" | "member" };
  workspace: { name: string; confidential: boolean };
  preferences: { memory_enabled: boolean; communication_language: string; prompt_language: string; share_memory_with_team: boolean };
  budget: { monthly_limit_usd: number; free_allowance_usd: number; per_user_monthly_limit_usd: number | null; allow_paid: boolean; max_interview_rounds: number };
  usage: { limitUsd: number; spentUsd: number; reservedUsd: number };
  models: { modelId: string; provider: string; name: string; priceIn: number; priceOut: number; freeTier: string; available: boolean; enabled: boolean; dataAccepted: boolean; verifiedAt: string }[];
  members: { userId: string; role: string; joinedAt: string; name: string }[];
  memory: { id: string; mine: boolean; kind: string; content: string; shared: boolean; updatedAt: string }[];
  invitations: { id: string; email: string; status: string; expiresAt: string }[];
  gateway: { configured: boolean; status: { status: string; last_checked_at: string | null } | null };
};

const SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "memory", label: "Memory" },
  { id: "team", label: "Team" },
  { id: "models", label: "Models" },
  { id: "budget", label: "Budget and usage" },
];

function useAction() {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async <T,>(key: string, fn: () => Promise<T>): Promise<T | null> => {
    setPending(key);
    setError(null);
    try {
      const out = await fn();
      router.refresh();
      return out;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return null;
    } finally {
      setPending(null);
    }
  };
  return { pending, error, run, setError };
}

export function SettingsView({ data }: { data: SettingsData }) {
  const owner = data.viewer.role === "owner";
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-[64rem] gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-10 flex flex-col gap-0.5 text-sm">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="block rounded-[var(--radius-sm)] px-2.5 py-1.5 text-ink-2 hover:bg-sunken hover:text-ink">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <h1 className="font-display text-[2.1rem] text-ink">Settings</h1>
          <Profile data={data} />
          <Memory data={data} />
          <Team data={data} owner={owner} />
          <Models data={data} owner={owner} />
          <Budget data={data} owner={owner} />
        </div>
      </div>
    </div>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-8 border-t border-rule pt-8 mt-10 first-of-type:mt-8">
      <h2 id={`${id}-h`} className="font-display text-2xl text-ink">
        {title}
      </h2>
      {intro ? <p className="mt-1.5 max-w-[40rem] text-ink-2">{intro}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={cx("flex items-start justify-between gap-6 py-3", disabled && "opacity-60")}>
      <span>
        <span className="block text-ink">{label}</span>
        {hint ? <span className="block text-sm text-ink-3">{hint}</span> : null}
      </span>
      <span className="relative mt-1 inline-flex shrink-0">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-10 rounded-full bg-rule-strong transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--c-focus)]" />
        <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-surface shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

function Profile({ data }: { data: SettingsData }) {
  const { pending, error, run } = useAction();
  const [name, setName] = useState(data.viewer.displayName);
  const save = (patch: Record<string, unknown>, key: string) => run(key, () => api("/api/preferences", { method: "PATCH", body: patch }));
  return (
    <Section id="profile" title="Profile" intro={`Signed in as ${data.viewer.email}.`}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="flex max-w-md items-end gap-2">
        <div className="flex-1">
          <Field label="Display name" htmlFor="display-name">
            <TextInput id="display-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </Field>
        </div>
        <Button onClick={() => save({ display_name: name }, "name")} pending={pending === "name"} disabled={!name.trim() || name === data.viewer.displayName}>
          Save
        </Button>
      </div>
      <div className="mt-6 flex max-w-md flex-col gap-1.5">
        <label htmlFor="lang" className="text-sm font-medium text-ink">
          Talk to me in
        </label>
        <select
          id="lang"
          defaultValue={data.preferences.communication_language}
          onChange={(e) => save({ communication_language: e.target.value }, "lang")}
          className="h-10 rounded-[var(--radius-md)] border border-rule-strong bg-surface px-3 text-ink"
        >
          <option value="auto">The language I write in</option>
          <option value="en">English</option>
          <option value="ta">Tamil</option>
          <option value="tanglish">Tanglish</option>
        </select>
        <p className="text-sm text-ink-3">Questions follow this. Final prompts are in English unless you pick another language when starting a session.</p>
      </div>
    </Section>
  );
}

function Memory({ data }: { data: SettingsData }) {
  const { pending, error, run } = useAction();
  const [content, setContent] = useState("");
  const [kind, setKind] = useState("preference");
  const [share, setShare] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const mine = data.memory.filter((m) => m.mine);
  const shared = data.memory.filter((m) => !m.mine);

  return (
    <Section
      id="memory"
      title="Memory"
      intro="What OFFSCRIPT may draw on in your sessions. Only entries relevant to a request are used, never the whole list. Nothing is saved without you adding it here."
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Toggle
        checked={data.preferences.memory_enabled}
        onChange={(v) => run("mem-toggle", () => api("/api/preferences", { method: "PATCH", body: { memory_enabled: v } }))}
        label="Use memory in my sessions"
        hint="When off, sessions ignore every entry below."
        disabled={pending === "mem-toggle"}
      />

      <form
        className="mt-4 flex flex-col gap-3 rounded-[var(--radius-md)] border border-rule p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await run("mem-add", () => api("/api/memory", { body: { kind, content, shared_with_team: share } }));
          if (ok) setContent("");
        }}
      >
        <label htmlFor="mem-content" className="text-sm font-medium text-ink">
          Add something to remember
        </label>
        <TextArea id="mem-content" rows={2} value={content} onChange={(e) => setContent(e.target.value)} maxLength={4000} placeholder="e.g. My client sites are for small Coimbatore businesses; keep copy plain and local." />
        <div className="flex flex-wrap items-center gap-3">
          <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-8 rounded-[var(--radius-sm)] border border-rule-strong bg-surface px-2 text-sm text-ink" aria-label="Memory type">
            <option value="preference">Preference</option>
            <option value="project_context">Project context</option>
            <option value="decision">Decision</option>
            <option value="team_knowledge">Team knowledge</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="accent-[var(--c-accent)]" />
            Share with the team
          </label>
          <Button size="sm" type="submit" pending={pending === "mem-add"} disabled={!content.trim()} className="ml-auto">
            Save to memory
          </Button>
        </div>
        <p className="text-xs text-ink-3">Passwords, API keys and tokens are refused.</p>
      </form>

      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-ink">Yours ({mine.length})</h3>
          <div className="flex gap-2">
            <a href="/api/memory?export=1" className="inline-flex h-8 items-center rounded-[var(--radius-sm)] border border-rule-strong px-3 text-sm text-ink hover:bg-sunken">
              Export
            </a>
            {mine.length ? (
              confirmClear ? (
                <>
                  <Button size="sm" variant="danger" pending={pending === "mem-clear"} onClick={() => run("mem-clear", () => api("/api/memory", { method: "DELETE" })).then(() => setConfirmClear(false))}>
                    Delete all {mine.length}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmClear(false)}>
                    Keep
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setConfirmClear(true)}>
                  Clear memory
                </Button>
              )
            ) : null}
          </div>
        </div>
        {mine.length === 0 ? <p className="mt-2 text-sm text-ink-3">Nothing saved yet.</p> : <MemoryList items={mine} editable />}
      </div>
      {shared.length ? (
        <div className="mt-6">
          <h3 className="text-sm font-medium text-ink">Shared by teammates ({shared.length})</h3>
          <MemoryList items={shared} editable={false} />
        </div>
      ) : null}
    </Section>
  );
}

function MemoryList({ items, editable }: { items: SettingsData["memory"]; editable: boolean }) {
  const { pending, error, run } = useAction();
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  return (
    <>
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      <ul className="mt-2 divide-y divide-rule border-y border-rule">
        {items.map((m) => (
          <li key={m.id} className="py-3">
            {editing === m.id ? (
              <div className="flex flex-col gap-2">
                <TextArea rows={2} value={text} onChange={(e) => setText(e.target.value)} aria-label="Edit memory entry" />
                <div className="flex gap-2">
                  <Button size="sm" variant="primary" pending={pending === `edit-${m.id}`} onClick={() => run(`edit-${m.id}`, () => api(`/api/memory/${m.id}`, { method: "PATCH", body: { content: text } })).then(() => setEditing(null))}>
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-ink-2 whitespace-pre-wrap">{m.content}</p>
                  <p className="mt-1 text-xs text-ink-3">
                    {m.kind.replace("_", " ")}
                    {m.shared ? ", shared with the team" : ""}
                  </p>
                </div>
                {editable ? (
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" onClick={() => run(`share-${m.id}`, () => api(`/api/memory/${m.id}`, { method: "PATCH", body: { shared_with_team: !m.shared } }))} pending={pending === `share-${m.id}`}>
                      {m.shared ? "Make private" : "Share"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing(m.id);
                        setText(m.content);
                      }}
                    >
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => run(`del-${m.id}`, () => api(`/api/memory/${m.id}`, { method: "DELETE" }))} pending={pending === `del-${m.id}`}>
                      Delete
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Team({ data, owner }: { data: SettingsData; owner: boolean }) {
  const { pending, error, run } = useAction();
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<{ email: string; link: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const openInvites = data.invitations.filter((i) => i.status === "open");

  return (
    <Section
      id="team"
      title="Team"
      intro={
        owner
          ? "Private workspace for up to five people. Members' private sessions and memory stay private to them, including from you."
          : `${data.workspace.name} is a private workspace. The owner manages who's in it.`
      }
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <ul className="divide-y divide-rule border-y border-rule">
        {data.members.map((m) => (
          <li key={m.userId} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-ink">
                {m.name}
                {m.userId === data.viewer.userId ? <span className="text-ink-3"> (you)</span> : null}
              </p>
              <p className="text-sm text-ink-3">Joined <LocalTime iso={m.joinedAt} mode="date" /></p>
            </div>
            <Badge tone={m.role === "owner" ? "accent" : "neutral"}>{m.role}</Badge>
            {owner && m.role !== "owner" ? (
              removing === m.userId ? (
                <span className="flex gap-1">
                  <Button size="sm" variant="danger" pending={pending === `rm-${m.userId}`} onClick={() => run(`rm-${m.userId}`, () => api(`/api/members/${m.userId}`, { method: "DELETE" })).then(() => setRemoving(null))}>
                    Remove
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(null)}>
                    Keep
                  </Button>
                </span>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setRemoving(m.userId)}>
                  Remove
                </Button>
              )
            ) : null}
          </li>
        ))}
      </ul>

      {owner ? (
        <>
          <form
            className="mt-6 flex max-w-md items-end gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await run("invite", () => api<{ link: string; email: string }>("/api/invitations", { body: { email } }));
              if (res) {
                setLink(res);
                setEmail("");
              }
            }}
          >
            <div className="flex-1">
              <Field label="Invite by email" htmlFor="invite-email">
                <TextInput id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
              </Field>
            </div>
            <Button type="submit" pending={pending === "invite"} disabled={!email.includes("@")}>
              Create invite link
            </Button>
          </form>
          {link ? (
            <div className="mt-4">
              <Notice
                tone="ok"
                title={`Invite link for ${link.email}`}
                action={
                  <Button
                    size="sm"
                    onClick={async () => {
                      await navigator.clipboard.writeText(link.link);
                      setCopied(true);
                    }}
                  >
                    {copied ? "Copied" : "Copy link"}
                  </Button>
                }
              >
                <span className="block break-all font-mono text-xs">{link.link}</span>
                Send it to them directly. It works once, expires in 7 days, and won't be shown again.
              </Notice>
            </div>
          ) : null}
          {openInvites.length ? (
            <div className="mt-6">
              <h3 className="text-sm font-medium text-ink">Open invitations</h3>
              <ul className="mt-2 divide-y divide-rule border-y border-rule">
                {openInvites.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 truncate text-ink-2">{i.email}</span>
                    <span className="text-ink-3">expires <LocalTime iso={i.expiresAt} mode="date" /></span>
                    <Button size="sm" variant="ghost" pending={pending === `rev-${i.id}`} onClick={() => run(`rev-${i.id}`, () => api(`/api/invitations/${i.id}`, { method: "DELETE" }))}>
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </Section>
  );
}

const FREE_LABEL: Record<string, { text: string; tone: "neutral" | "ok" | "danger" }> = {
  unverified: { text: "Free tier unverified", tone: "neutral" },
  eligible: { text: "Free tier confirmed", tone: "ok" },
  ineligible: { text: "Not on free tier", tone: "danger" },
};

function Models({ data, owner }: { data: SettingsData; owner: boolean }) {
  const { pending, error, run } = useAction();
  const [sync, setSync] = useState<{ credits: { balance: string; totalUsed: string } | null; checkedAt: string } | null>(null);
  const patch = (id: string, body: Record<string, boolean>) => run(`m-${id}`, () => api(`/api/settings/models/${id}`, { method: "PATCH", body }));

  return (
    <Section
      id="models"
      title="Models"
      intro={
        <>
          Every call goes through Vercel AI Gateway with the workspace key. The router picks per stage from enabled models, in a provisional preference order that hasn't been benchmarked yet.
          {data.workspace.confidential ? " Because this workspace is confidential, a model is only used after you accept its provider's data-handling terms." : ""}
        </>
      }
    >
      {!data.gateway.configured ? (
        <Notice tone="warn" title="AI Gateway key missing">
          Add <code className="font-mono">AI_GATEWAY_API_KEY</code> to the server environment. Sessions can't run model stages until then.
        </Notice>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {owner ? (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            pending={pending === "sync"}
            disabled={!data.gateway.configured}
            onClick={async () => {
              const res = await run("sync", () => api<{ credits: { balance: string; totalUsed: string } | null; checkedAt: string }>("/api/settings/models/sync", { body: {} }));
              if (res) setSync(res);
            }}
          >
            Check prices and availability
          </Button>
          {sync?.credits ? (
            <span className="text-sm text-ink-2">
              Gateway balance ${Number(sync.credits.balance).toFixed(2)}, used ${Number(sync.credits.totalUsed).toFixed(2)}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[38rem] text-sm">
          <thead>
            <tr className="border-b border-rule text-left text-ink-3">
              <th className="py-2 pr-3 font-normal">Model</th>
              <th className="py-2 pr-3 font-normal">Per million tokens</th>
              <th className="py-2 pr-3 font-normal">Status</th>
              {owner ? <th className="py-2 pr-3 font-normal">Data terms</th> : null}
              {owner ? <th className="py-2 font-normal">Use</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {data.models.map((m) => (
              <tr key={m.modelId} className={cx(!m.enabled && "opacity-60")}>
                <td className="py-3 pr-3">
                  <p className="text-ink">{m.name}</p>
                  <p className="font-mono text-xs text-ink-3">{m.modelId}</p>
                </td>
                <td className="py-3 pr-3 text-ink-2 whitespace-nowrap">
                  ${m.priceIn.toFixed(2)} in, ${m.priceOut.toFixed(2)} out
                  <span className="block text-xs text-ink-3">checked <LocalTime iso={m.verifiedAt} mode="date" /></span>
                </td>
                <td className="py-3 pr-3">
                  <div className="flex flex-col items-start gap-1">
                    <Badge tone={FREE_LABEL[m.freeTier]?.tone}>{FREE_LABEL[m.freeTier]?.text ?? m.freeTier}</Badge>
                    {!m.available ? <Badge tone="danger">Unavailable</Badge> : null}
                  </div>
                </td>
                {owner ? (
                  <td className="py-3 pr-3">
                    <label className="flex items-center gap-2 text-ink-2">
                      <input type="checkbox" className="accent-[var(--c-accent)]" checked={m.dataAccepted} disabled={pending === `m-${m.modelId}`} onChange={(e) => patch(m.modelId, { data_policy_accepted: e.target.checked })} />
                      Accepted
                    </label>
                  </td>
                ) : null}
                {owner ? (
                  <td className="py-3">
                    <label className="flex items-center gap-2 text-ink-2">
                      <input type="checkbox" className="accent-[var(--c-accent)]" checked={m.enabled} disabled={pending === `m-${m.modelId}`} onChange={(e) => patch(m.modelId, { enabled: e.target.checked })} />
                      Enabled
                    </label>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-ink-3">
        Free-tier status is learned from real Gateway responses: a model the Gateway refuses on the free tier is marked and skipped while paid usage is off.
      </p>
    </Section>
  );
}

function Budget({ data, owner }: { data: SettingsData; owner: boolean }) {
  const { pending, error, run } = useAction();
  const b = data.budget;
  const [limit, setLimit] = useState(String(b.monthly_limit_usd));
  const [allowance, setAllowance] = useState(String(b.free_allowance_usd));
  const [perUser, setPerUser] = useState(b.per_user_monthly_limit_usd === null ? "" : String(b.per_user_monthly_limit_usd));
  const [rounds, setRounds] = useState(String(b.max_interview_rounds));
  const [confirmPaid, setConfirmPaid] = useState(false);
  const used = data.usage.spentUsd + data.usage.reservedUsd;
  const pct = data.usage.limitUsd > 0 ? Math.min(100, (used / data.usage.limitUsd) * 100) : 100;

  return (
    <Section
      id="budget"
      title="Budget and usage"
      intro="Spend is reserved before each model call and settled with the actual cost afterwards, so the limit can't be overrun by parallel sessions."
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="max-w-md">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-ink">This month</span>
          <span className="text-ink-2">
            ${data.usage.spentUsd.toFixed(4)} of ${data.usage.limitUsd.toFixed(2)}
            {data.usage.reservedUsd > 0 ? `, $${data.usage.reservedUsd.toFixed(4)} in progress` : ""}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken" role="meter" aria-valuemin={0} aria-valuemax={data.usage.limitUsd} aria-valuenow={used} aria-label="Monthly AI spend">
          <div className={cx("h-full rounded-full", pct > 90 ? "bg-danger" : "bg-accent")} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-sm text-ink-3">
          {b.allow_paid
            ? "Paid usage is on. The monthly limit applies."
            : `Paid usage is off. The effective limit is the lower of the monthly limit and the free allowance ($${b.free_allowance_usd.toFixed(2)}).`}
        </p>
      </div>

      {owner ? (
        <form
          className="mt-6 grid max-w-xl gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run("budget", () =>
              api("/api/settings/budget", {
                method: "PATCH",
                body: {
                  monthly_limit_usd: Number(limit),
                  free_allowance_usd: Number(allowance),
                  per_user_monthly_limit_usd: perUser.trim() === "" ? null : Number(perUser),
                  max_interview_rounds: Number(rounds),
                },
              }),
            );
          }}
        >
          <Field label="Monthly limit (USD)" htmlFor="limit">
            <TextInput id="limit" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </Field>
          <Field label="Free allowance (USD)" htmlFor="allowance" hint="The Gateway's monthly free credit.">
            <TextInput id="allowance" inputMode="decimal" value={allowance} onChange={(e) => setAllowance(e.target.value)} />
          </Field>
          <Field label="Per-person limit (USD)" htmlFor="per-user" hint="Leave empty for no per-person cap.">
            <TextInput id="per-user" inputMode="decimal" value={perUser} onChange={(e) => setPerUser(e.target.value)} />
          </Field>
          <Field label="Most question rounds per session" htmlFor="rounds">
            <TextInput id="rounds" inputMode="numeric" value={rounds} onChange={(e) => setRounds(e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" pending={pending === "budget"}>
              Save budget
            </Button>
          </div>
        </form>
      ) : null}

      {owner ? (
        <div className="mt-8 max-w-xl rounded-[var(--radius-md)] border border-rule p-4">
          <p className="font-medium text-ink">Paid usage</p>
          {b.allow_paid ? (
            <>
              <p className="mt-1 text-sm text-ink-2">On. Models outside the free tier can be used, up to the monthly limit.</p>
              <Button className="mt-3" size="sm" pending={pending === "paid"} onClick={() => run("paid", () => api("/api/settings/budget", { method: "PATCH", body: { allow_paid: false } }))}>
                Turn off paid usage
              </Button>
            </>
          ) : confirmPaid ? (
            <>
              <p className="mt-1 text-sm text-ink-2">
                Turning this on lets sessions use models that bill your purchased Gateway credits, up to ${b.monthly_limit_usd.toFixed(2)} a month. Buying Gateway credits also ends the Gateway's monthly free credit for your Vercel team.
              </p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="primary" pending={pending === "paid"} onClick={() => run("paid", () => api("/api/settings/budget", { method: "PATCH", body: { allow_paid: true, confirm_paid: true } })).then(() => setConfirmPaid(false))}>
                  Allow paid usage
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmPaid(false)}>
                  Keep it off
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-2">Off. When the free allowance runs out or no free model fits, sessions pause and tell you why instead of spending.</p>
              <Button className="mt-3" size="sm" onClick={() => setConfirmPaid(true)}>
                Review paid usage
              </Button>
            </>
          )}
        </div>
      ) : null}
    </Section>
  );
}
