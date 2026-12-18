import "server-only";
import { NextResponse } from "next/server";
import { sessionClient } from "./supabase/server";
import { adminClient } from "./supabase/admin";

// 교사 로그인 확인. 로그인했더라도 teachers 허용 목록에 이메일이 있어야 통과한다.
export async function requireTeacher() {
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { user: null, denied: NextResponse.json({ error: "교사 로그인이 필요합니다." }, { status: 401 }) };
  }
  const { data: teacher } = await adminClient()
    .from("teachers")
    .select("email")
    .eq("email", (data.user.email ?? "").toLowerCase())
    .maybeSingle();
  if (!teacher) {
    return { user: null, denied: NextResponse.json({ error: "교사 명단에 없는 계정입니다." }, { status: 403 }) };
  }
  return { user: data.user, denied: null };
}

export function fail(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : String(error);
  return NextResponse.json({ error: message }, { status });
}
