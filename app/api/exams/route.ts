import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { fail } from "@/lib/auth";

export const dynamic = "force-dynamic";

// 학생 화면용: 공개된 시험 목록(정답은 보내지 않는다).
export async function GET() {
  try {
    const db = adminClient();
    const { data, error } = await db
      .from("exams")
      .select("id, title, subject, unit_name, problem_pdf_path, created_at, questions(count)")
      .eq("active", true)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const exams = (data ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      subject: e.subject,
      unit_name: e.unit_name,
      has_pdf: Boolean(e.problem_pdf_path),
      question_count: (e.questions as unknown as { count: number }[])[0]?.count ?? 0,
    }));
    return NextResponse.json({ exams });
  } catch (e) {
    return fail(e, 500);
  }
}
