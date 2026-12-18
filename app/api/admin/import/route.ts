import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { fail, requireTeacher } from "@/lib/auth";
import { scoreAnswers, type Question } from "@/lib/grading";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// CSV 일괄 입력: class_name, student_code, q1, q2, ...
export async function POST(req: Request) {
  const { denied } = await requireTeacher();
  if (denied) return denied;
  try {
    const body = await req.json();
    const examId = Number(body.examId);
    const rows = (body.rows ?? []) as Record<string, string>[];
    const db = adminClient();
    const { data: exam, error } = await db
      .from("exams")
      .select("id, questions(number, correct_answer, explanation)")
      .eq("id", examId)
      .single();
    if (error || !exam) throw new Error("시험을 찾을 수 없습니다.");
    const questions = exam.questions as Question[];
    const required = ["class_name", "student_code", ...questions.map((q) => `q${q.number}`)];
    const columns = Object.keys(rows[0] ?? {});
    const missing = required.filter((c) => !columns.includes(c));
    if (missing.length) throw new Error(`필수 열이 없습니다: ${missing.join(", ")}`);

    let success = 0;
    const errors: string[] = [];
    for (const [i, row] of rows.entries()) {
      try {
        const className = String(row.class_name ?? "").trim();
        const studentCode = String(row.student_code ?? "").trim();
        if (!className || !studentCode) throw new Error("학급과 응시코드가 비어 있습니다.");
        const answers: Record<number, number> = {};
        for (const q of questions) answers[q.number] = Number(row[`q${q.number}`]);
        const result = scoreAnswers(questions, answers);
        const { error: saveError } = await db.rpc("save_submission", {
          p_exam_id: examId,
          p_class_name: className,
          p_student_code: studentCode,
          p_score: result.score,
          p_correct_count: result.correct_count,
          p_responses: result.details.map((d) => ({
            question_number: d.question_number,
            selected_answer: d.selected_answer,
            is_correct: d.is_correct,
          })),
        });
        if (saveError) throw saveError;
        success++;
      } catch (e) {
        errors.push(`${i + 2}행: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return NextResponse.json({ success, errors });
  } catch (e) {
    return fail(e);
  }
}
