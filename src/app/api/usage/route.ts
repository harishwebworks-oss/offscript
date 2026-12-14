import { NextResponse } from "next/server";
import { handle, HttpError, requireMembership, requireSession } from "@/lib/http";

/** This month's actual spend, open reservations and the effective limit. */
export function GET() {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    const { data, error } = await s.db.rpc("month_usage", { p_workspace: m.workspaceId });
    if (error) throw new HttpError(500, error.message);
    const row = Array.isArray(data) ? data[0] : data;
    return NextResponse.json({
      limitUsd: Number(row?.limit_usd ?? 0),
      spentUsd: Number(row?.spent_usd ?? 0),
      reservedUsd: Number(row?.reserved_usd ?? 0),
      allowPaid: Boolean(row?.allow_paid),
    });
  });
}
