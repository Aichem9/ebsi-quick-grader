import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { fail } from "@/lib/auth";
import { scoreAnswers, type Question } from "@/lib/grading";

export const dynamic = "force-dynamic";

// 학생 답안 제출 → 서버에서 채점 → 저장. 정답은 제출 뒤 결과에만 담긴다.
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const examId = Number(body.examId);
    const className = String(body.className ?? "").trim().slice(0, 20);
    const studentCode = String(body.studentCode ?? "").trim().slice(0, 20);
    if (!className || !studentCode) throw new Error("학급과 응시코드를 모두 입력하세요.");

    const db = adminClient();
    const { data: exam, error } = await db
      .from("exams")
      .select("id, title, active, retake_policy, questions(number, correct_answer, explanation)")
      .eq("id", examId)
      .single();
    if (error || !exam || !exam.active) throw new Error("응시할 수 없는 시험입니다.");

    const { count } = await db
      .from("submissions")
      .select("id", { count: "exact", head: true })
      .eq("exam_id", examId)
      .eq("class_name", className)
      .eq("student_code", studentCode);
    const previous = count ?? 0;
    if (exam.retake_policy === "first" && previous > 0) {
      throw new Error("이 시험은 최초 제출만 인정됩니다.");
    }

    const answers: Record<number, number> = {};
    for (const [k, v] of Object.entries(body.answers ?? {})) answers[Number(k)] = Number(v);
    const result = scoreAnswers(exam.questions as Question[], answers);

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

    return NextResponse.json({
      ...result,
      attempt: previous + 1,
      question_count: result.details.length,
      exam_title: exam.title,
    });
  } catch (e) {
    return fail(e);
  }
}
