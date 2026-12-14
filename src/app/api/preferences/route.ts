import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, HttpError, parseBody, requireSession } from "@/lib/http";

const body = z.object({
  memory_enabled: z.boolean().optional(),
  theme: z.enum(["system", "light", "dark"]).optional(),
  communication_language: z.enum(["auto", "en", "ta", "tanglish"]).optional(),
  prompt_language: z.string().regex(/^[a-z]{2}(-[A-Za-z]{2,4})?$/).optional(),
  share_memory_with_team: z.boolean().optional(),
  display_name: z.string().trim().min(1).max(80).optional(),
});

export function PATCH(req: Request) {
  return handle(async () => {
    const s = await requireSession();
    const { display_name, ...prefs } = await parseBody(req, body);
    if (Object.keys(prefs).length) {
      const { error } = await s.db.from("user_preferences").update(prefs).eq("user_id", s.userId);
      if (error) throw new HttpError(400, error.message);
    }
    if (display_name) {
      const { error } = await s.db.from("profiles").update({ display_name }).eq("id", s.userId);
      if (error) throw new HttpError(400, error.message);
    }
    return NextResponse.json({ ok: true });
  });
}
