import "server-only";
import { NextResponse } from "next/server";
import { sessionClient } from "./supabase/server";

// 교사 로그인 확인. 교사 계정은 Supabase 대시보드에서만 만든다(회원가입 기능 없음).
export async function requireTeacher() {
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { user: null, denied: NextResponse.json({ error: "교사 로그인이 필요합니다." }, { status: 401 }) };
  }
  return { user: data.user, denied: null };
}

export function fail(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : String(error);
  return NextResponse.json({ error: message }, { status });
}
