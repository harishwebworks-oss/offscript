import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createUserClient } from "@/lib/supabase/server";
import { ConflictError } from "@/lib/workflow/orchestrator";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = "error",
  ) {
    super(message);
  }
}

export type AuthedSession = { db: SupabaseClient; userId: string; email: string };

export async function requireSession(): Promise<AuthedSession> {
  const db = await createUserClient();
  if (!db) throw new HttpError(503, "Supabase is not configured.", "not_configured");
  const { data, error } = await db.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || !sub) throw new HttpError(401, "Sign in to continue.", "unauthenticated");
  return { db, userId: sub, email: String(data.claims.email ?? "") };
}

export type Membership = { workspaceId: string; role: "owner" | "member"; workspaceName: string; confidential: boolean };

export async function requireMembership(s: AuthedSession): Promise<Membership> {
  const { data, error } = await s.db
    .from("workspace_members")
    .select("workspace_id, role, workspaces(name, confidential)")
    .eq("user_id", s.userId)
    .order("joined_at")
    .limit(1)
    .maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!data) throw new HttpError(403, "Your account is not part of a workspace yet.", "no_workspace");
  const ws = (Array.isArray(data.workspaces) ? data.workspaces[0] : data.workspaces) as { name: string; confidential: boolean } | null;
  return {
    workspaceId: data.workspace_id as string,
    role: data.role as "owner" | "member",
    workspaceName: ws?.name ?? "Workspace",
    confidential: ws?.confidential !== false,
  };
}

export async function parseBody<T extends z.ZodType>(req: Request, schema: T, maxBytes = 64_000): Promise<z.infer<T>> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) throw new HttpError(413, "Request is too large.", "too_large");
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "Request is too large.", "too_large");
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, "Request body must be JSON.", "bad_json");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new HttpError(400, first ? `${first.path.join(".") || "body"}: ${first.message}` : "Invalid request.", "invalid");
  }
  return parsed.data;
}

/** Best-effort per-instance limiter. Spend is enforced separately and atomically in the database. */
const buckets = new Map<string, { tokens: number; at: number }>();
export function rateLimit(key: string, perMinute: number) {
  const now = Date.now();
  const b = buckets.get(key) ?? { tokens: perMinute, at: now };
  b.tokens = Math.min(perMinute, b.tokens + ((now - b.at) / 60_000) * perMinute);
  b.at = now;
  if (b.tokens < 1) throw new HttpError(429, "Too many requests. Wait a few seconds and try again.", "rate_limited");
  b.tokens -= 1;
  buckets.set(key, b);
  if (buckets.size > 5000) buckets.clear();
}

export function handle(fn: () => Promise<Response>): Promise<Response> {
  return fn().catch((err: unknown) => {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    if (err instanceof ConflictError) return NextResponse.json({ error: err.message, code: "conflict" }, { status: 409 });
    const message = err instanceof Error ? err.message : "Unexpected error.";
    // Structured log without request bodies: prompt content is never logged by default.
    console.error(JSON.stringify({ level: "error", msg: "request_failed", error: message }));
    return NextResponse.json({ error: message, code: "error" }, { status: 400 });
  });
}

export const uuid = z.uuid();
