import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { readPublicEnv } from "@/lib/env";
import { readServerEnv } from "@/lib/env.server";

/** User-scoped client. Every query runs under the signed-in user's RLS policies. */
export async function createUserClient(): Promise<SupabaseClient | null> {
  const env = readPublicEnv();
  if (!env) return null;
  const cookieStore = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Service-role client. Bypasses RLS — only for invitation acceptance, workspace bootstrap
 * and audit writes, each of which performs its own authorization checks first.
 */
export function createServiceClient(): SupabaseClient | null {
  const pub = readPublicEnv();
  const srv = readServerEnv();
  if (!pub || !srv) return null;
  return createAdminClient(pub.NEXT_PUBLIC_SUPABASE_URL, srv.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
