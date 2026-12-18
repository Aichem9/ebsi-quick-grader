import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { fail } from "@/lib/auth";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 교사 자가 등록. 계정은 바로 만들지만 status = 'pending'이라 관리자가 승인해야 쓸 수 있다.
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const name = String(body.name ?? "").trim().slice(0, 30);
    const subject = String(body.subject ?? "").trim().slice(0, 30);
    if (!EMAIL.test(email)) throw new Error("이메일 형식이 올바르지 않습니다.");
    if (password.length < 8) throw new Error("비밀번호는 8자 이상이어야 합니다.");
    if (!name) throw new Error("이름을 입력하세요.");

    const db = adminClient();
    const { data: existing } = await db.from("teachers").select("user_id, status").eq("email", email).maybeSingle();
    if (existing?.user_id) throw new Error("이미 등록된 이메일입니다. 로그인하세요.");

    const { data: created, error: createError } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, subject },
    });
    if (createError || !created.user) {
      const msg = createError?.message ?? "";
      if (/already|registered|exists/i.test(msg)) throw new Error("이미 등록된 이메일입니다. 로그인하세요.");
      if (/password/i.test(msg)) throw new Error("비밀번호가 너무 약합니다. 더 길고 복잡하게 정하세요.");
      throw createError ?? new Error("계정을 만들지 못했습니다.");
    }

    // 관리자가 미리 명단에 넣어 둔 이메일이면 기존 상태(승인 등)를 그대로 둔다.
    const { error: upsertError } = existing
      ? await db.from("teachers").update({ user_id: created.user.id, name, subject }).eq("email", email)
      : await db.from("teachers").insert({ email, name, subject, user_id: created.user.id, status: "pending" });
    if (upsertError) {
      await db.auth.admin.deleteUser(created.user.id);
      throw upsertError;
    }
    return NextResponse.json({ status: existing?.status ?? "pending" });
  } catch (e) {
    return fail(e);
  }
}
