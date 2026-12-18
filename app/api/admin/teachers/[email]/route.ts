import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { fail, requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ email: string }> };

// 승인·거절·관리자 지정
export async function PATCH(req: Request, { params }: Ctx) {
  const { teacher: me, denied } = await requireAdmin();
  if (denied) return denied;
  try {
    const email = decodeURIComponent((await params).email).toLowerCase();
    const body = await req.json();
    const update: Record<string, unknown> = {};
    if (body.status) {
      if (!["pending", "approved", "rejected"].includes(body.status)) throw new Error("잘못된 상태입니다.");
      if (email === me.email && body.status !== "approved") throw new Error("자기 계정의 승인은 취소할 수 없습니다.");
      update.status = body.status;
      update.approved_at = body.status === "approved" ? new Date().toISOString() : null;
      update.approved_by = body.status === "approved" ? me.email : null;
    }
    if (typeof body.isAdmin === "boolean") {
      if (email === me.email && !body.isAdmin) throw new Error("자기 계정의 관리자 권한은 해제할 수 없습니다.");
      update.is_admin = body.isAdmin;
    }
    const { error } = await adminClient().from("teachers").update(update).eq("email", email);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

// 등록 삭제(로그인 계정도 함께 지운다). 그 교사가 만든 시험은 남는다.
export async function DELETE(_req: Request, { params }: Ctx) {
  const { teacher: me, denied } = await requireAdmin();
  if (denied) return denied;
  try {
    const email = decodeURIComponent((await params).email).toLowerCase();
    if (email === me.email) throw new Error("자기 계정은 삭제할 수 없습니다.");
    const db = adminClient();
    const { data: row } = await db.from("teachers").select("user_id").eq("email", email).maybeSingle();
    const { error } = await db.from("teachers").delete().eq("email", email);
    if (error) throw error;
    if (row?.user_id) await db.auth.admin.deleteUser(row.user_id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
