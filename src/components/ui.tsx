import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  pending?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", pending, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cx(
        "inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-sm rounded-[var(--radius-sm)]" : "h-10 px-4 text-[0.875rem] rounded-[var(--radius-md)]",
        variant === "primary" && "bg-accent text-accent-ink hover:brightness-110",
        variant === "secondary" && "border border-rule-strong bg-surface text-ink hover:bg-sunken",
        variant === "ghost" && "text-ink-2 hover:text-ink hover:bg-sunken",
        variant === "danger" && "border border-rule-strong text-danger hover:bg-danger-soft",
        className,
      )}
      {...rest}
    >
      {pending ? <span className="size-3.5 rounded-full border-2 border-current border-r-transparent animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
});

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

const inputBase =
  "w-full bg-surface text-ink placeholder:text-ink-3 border border-rule-strong rounded-[var(--radius-md)] px-3 text-base transition-[border-color,box-shadow] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25";

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextInput({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(inputBase, "h-10", className)} {...rest} />;
});

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx(inputBase, "py-2.5 leading-6 resize-y", className)} {...rest} />;
});

export function Badge({ tone = "neutral", children, title }: { tone?: "neutral" | "accent" | "ok" | "warn" | "danger"; children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={cx(
        "inline-flex items-center h-6 px-2 rounded-[var(--radius-sm)] text-xs font-medium whitespace-nowrap",
        tone === "neutral" && "bg-sunken text-ink-2",
        tone === "accent" && "bg-accent-soft text-accent",
        tone === "ok" && "bg-ok-soft text-ok",
        tone === "warn" && "bg-warn-soft text-warn",
        tone === "danger" && "bg-danger-soft text-danger",
      )}
    >
      {children}
    </span>
  );
}

export function Notice({ tone = "neutral", title, children, action }: { tone?: "neutral" | "warn" | "danger" | "ok"; title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cx(
        "flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between rounded-[var(--radius-md)] border px-4 py-3 text-sm",
        tone === "neutral" && "border-rule bg-sunken text-ink-2",
        tone === "warn" && "border-warn/30 bg-warn-soft text-ink",
        tone === "danger" && "border-danger/30 bg-danger-soft text-ink",
        tone === "ok" && "border-ok/30 bg-ok-soft text-ink",
      )}
    >
      <div className="flex flex-col gap-0.5">
        {title ? <p className="font-medium text-ink">{title}</p> : null}
        <div>{children}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** The OFFSCRIPT mark: a baseline that steps off its line. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none">
      <path d="M3 16.5h8.5L14 8.5h7" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="21" cy="8.5" r="1.6" fill="var(--c-accent)" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2 text-ink", className)}>
      <Mark className="size-5" />
      <span className="font-display text-[1.05rem] font-semibold tracking-[0.06em]">OFFSCRIPT</span>
    </span>
  );
}

export const Icon = {
  panelLeft: (p: { className?: string }) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className={p.className} aria-hidden>
      <rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2" />
      <path d="M7.5 3.75v12.5" />
    </svg>
  ),
  panelRight: (p: { className?: string }) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className={p.className} aria-hidden>
      <rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2" />
      <path d="M12.5 3.75v12.5" />
    </svg>
  ),
  plus: (p: { className?: string }) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className={p.className} aria-hidden>
      <path d="M10 4.5v11M4.5 10h11" strokeLinecap="round" />
    </svg>
  ),
  copy: (p: { className?: string }) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className={p.className} aria-hidden>
      <rect x="6.75" y="6.75" width="9.5" height="9.5" rx="1.5" />
      <path d="M13.25 6.75V5.25a1.5 1.5 0 0 0-1.5-1.5h-6.5a1.5 1.5 0 0 0-1.5 1.5v6.5a1.5 1.5 0 0 0 1.5 1.5h1.5" />
    </svg>
  ),
  close: (p: { className?: string }) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className={p.className} aria-hidden>
      <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" strokeLinecap="round" />
    </svg>
  ),
  menu: (p: { className?: string }) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className={p.className} aria-hidden>
      <path d="M3.5 6h13M3.5 10h13M3.5 14h13" strokeLinecap="round" />
    </svg>
  ),
};
