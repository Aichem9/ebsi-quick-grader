import "server-only";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { sessionClient } from "./supabase/server";
import { adminClient } from "./supabase/admin";

export type TeacherRow = {
  email: string;
  name: string;
  subject: string;
  status: "pending" | "approved" | "rejected";
  is_admin: boolean;
};

const deny = (error: string, status: number) => ({
  user: null,
  teacher: null,
  denied: NextResponse.json({ error }, { status }),
});

// 로그인한 사용자와 교사 명단 정보를 함께 읽는다.
export async function currentTeacher(): Promise<{ user: User | null; teacher: TeacherRow | null }> {
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { user: null, teacher: null };
  const { data: teacher } = await adminClient()
    .from("teachers")
    .select("email, name, subject, status, is_admin")
    .eq("email", (data.user.email ?? "").toLowerCase())
    .maybeSingle();
  return { user: data.user, teacher: (teacher as TeacherRow) ?? null };
}

// 승인된 교사만 통과한다.
export async function requireTeacher() {
  const { user, teacher } = await currentTeacher();
  if (!user) return deny("교사 로그인이 필요합니다.", 401);
  if (!teacher) return deny("교사 명단에 없는 계정입니다.", 403);
  if (teacher.status === "pending") return deny("관리자 승인을 기다리고 있습니다.", 403);
  if (teacher.status !== "approved") return deny("승인되지 않은 계정입니다.", 403);
  return { user, teacher, denied: null };
}

// 승인된 관리자만 통과한다.
export async function requireAdmin() {
  const result = await requireTeacher();
  if (result.denied) return result;
  if (!result.teacher.is_admin) return deny("관리자만 할 수 있습니다.", 403);
  return result;
}

export function fail(error: unknown, status = 400) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error);
  return NextResponse.json({ error: message }, { status });
}
