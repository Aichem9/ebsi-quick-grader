import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { fail, requireTeacher } from "@/lib/auth";
import { fetchAll } from "@/lib/fetch-all";
import { pickSubmissions, type RetakePolicy, type SubmissionRow } from "@/lib/grading";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { denied } = await requireTeacher();
  if (denied) return denied;
  try {
    const examId = Number(new URL(req.url).searchParams.get("examId"));
    const db = adminClient();
    const { data: exam, error } = await db
      .from("exams")
      .select("id, title, subject, retake_policy, questions(number, correct_answer)")
      .eq("id", examId)
      .single();
    if (error || !exam) throw new Error("시험을 찾을 수 없습니다.");
    const questions = [...exam.questions].sort((a, b) => a.number - b.number);

    const all = await fetchAll<SubmissionRow>((from, to) =>
      db
        .from("submissions")
        .select("id, class_name, student_code, score, correct_count, submitted_at")
        .eq("exam_id", examId)
        .order("id")
        .range(from, to),
    );
    const students = pickSubmissions(all, exam.retake_policy as RetakePolicy);
    if (!students.length) {
      return NextResponse.json({ exam, summary: null, students: [], items: [], total_submissions: 0 });
    }

    const ids = students.map((s) => s.id);
    type Resp = { submission_id: number; question_number: number; is_correct: boolean };
    const responses: Resp[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      responses.push(
        ...(await fetchAll<Resp>((from, to) =>
          db
            .from("responses")
            .select("submission_id, question_number, is_correct")
            .in("submission_id", chunk)
            .order("id")
            .range(from, to),
        )),
      );
    }

    const items = questions.map((q) => {
      const subset = responses.filter((r) => r.question_number === q.number);
      const wrong = subset.filter((r) => !r.is_correct).length;
      return {
        number: q.number,
        correct_answer: q.correct_answer,
        responders: subset.length,
        wrong,
        wrong_rate: subset.length ? Math.round((wrong / subset.length) * 1000) / 10 : 0,
      };
    });
    const scores = students.map((s) => Number(s.score));
    const round = (n: number) => Math.round(n * 10) / 10;
    const summary = {
      count: students.length,
      mean: round(scores.reduce((a, b) => a + b, 0) / scores.length),
      max: round(Math.max(...scores)),
      min: round(Math.min(...scores)),
    };
    return NextResponse.json({ exam: { ...exam, questions: undefined }, summary, students, items, total_submissions: all.length });
  } catch (e) {
    return fail(e);
  }
}
