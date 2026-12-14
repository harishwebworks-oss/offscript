import "server-only";
import { z } from "zod";

const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(20),
  OFFSCRIPT_OWNER_EMAIL: z.email().transform((v) => v.toLowerCase()),
  OFFSCRIPT_APP_URL: z.url(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

export type SetupItem = { key: string; purpose: string; present: boolean };

/** Every external credential or setting the app needs, for the setup screen and docs. */
export function setupChecklist(): SetupItem[] {
  const has = (k: string) => Boolean(process.env[k] && process.env[k]!.trim().length > 0);
  return [
    { key: "NEXT_PUBLIC_SUPABASE_URL", purpose: "Supabase project URL", present: has("NEXT_PUBLIC_SUPABASE_URL") },
    { key: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", purpose: "Supabase publishable key (browser-safe)", present: has("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") },
    { key: "SUPABASE_SECRET_KEY", purpose: "Supabase secret key, server only — used for invitations and bootstrap", present: has("SUPABASE_SECRET_KEY") },
    { key: "OFFSCRIPT_OWNER_EMAIL", purpose: "Email allowed to create the first workspace", present: has("OFFSCRIPT_OWNER_EMAIL") },
    { key: "OFFSCRIPT_APP_URL", purpose: "Public URL of this deployment, used in invitation links", present: has("OFFSCRIPT_APP_URL") },
    { key: "AI_GATEWAY_API_KEY", purpose: "Vercel AI Gateway key (not needed on Vercel when OIDC is enabled)", present: aiGatewayConfigured() },
  ];
}

export function readServerEnv(): ServerEnv | null {
  const parsed = serverSchema.safeParse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    OFFSCRIPT_OWNER_EMAIL: process.env.OFFSCRIPT_OWNER_EMAIL,
    OFFSCRIPT_APP_URL: process.env.OFFSCRIPT_APP_URL,
  });
  return parsed.success ? parsed.data : null;
}

export function aiGatewayConfigured(): boolean {
  // On Vercel the OIDC token arrives per request (x-vercel-oidc-token header),
  // not as an environment variable, so running on Vercel counts as configured.
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL === "1");
}
