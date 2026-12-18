import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { fail, requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const { denied } = await requireAdmin();
  if (denied) return denied;
  try {
    const { data, error } = await adminClient()
      .from("teachers")
      .select("email, name, subject, status, is_admin, created_at, approved_at, approved_by, user_id")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({
      teachers: (data ?? []).map(({ user_id, ...t }) => ({ ...t, registered: Boolean(user_id) })),
    });
  } catch (e) {
    return fail(e, 500);
  }
}
