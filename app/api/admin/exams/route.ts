import { NextResponse } from "next/server";
import { adminClient, PDF_BUCKET } from "@/lib/supabase/admin";
import { fail, requireTeacher } from "@/lib/auth";
import { normalizeQuestions } from "@/lib/parse";
import { RETAKE_POLICIES } from "@/lib/grading";

export const dynamic = "force-dynamic";

export async function GET() {
  const { denied } = await requireTeacher();
  if (denied) return denied;
  try {
    const db = adminClient();
    const { data, error } = await db
      .from("exams")
      .select("id, title, subject, unit_name, active, retake_policy, problem_pdf_name, created_at, questions(count)")
      .order("created_at", { ascending: false });
    if (error) throw error;
    const exams = (data ?? []).map((e) => ({
      ...e,
      questions: undefined,
      question_count: (e.questions as unknown as { count: number }[])[0]?.count ?? 0,
    }));
    return NextResponse.json({ exams });
  } catch (e) {
    return fail(e, 500);
  }
}

// 검토한 시험 저장. 임시 폴더에 올린 문제 PDF는 시험 폴더로 옮긴다.
export async function POST(req: Request) {
  const { user, denied } = await requireTeacher();
  if (denied) return denied;
  try {
    const body = await req.json();
    const title = String(body.title ?? "").trim();
    const subject = String(body.subject ?? "").trim();
    if (!title) throw new Error("시험명을 입력하세요.");
    if (!subject) throw new Error("과목을 선택하세요.");
    const policy = String(body.retakePolicy ?? "latest");
    if (!RETAKE_POLICIES.some((p) => p.value === policy)) throw new Error("지원하지 않는 재응시 정책입니다.");
    const questions = normalizeQuestions(body.questions);

    const db = adminClient();
    let pdfPath: string | null = null;
    const tmpPath = body.problemPath ? String(body.problemPath) : "";
    if (tmpPath) {
      if (!tmpPath.startsWith(`tmp/${user.id}/`)) throw new Error("잘못된 PDF 경로입니다.");
      pdfPath = `exams/${crypto.randomUUID()}.pdf`;
      const { error: moveError } = await db.storage.from(PDF_BUCKET).move(tmpPath, pdfPath);
      if (moveError) throw moveError;
    }

    const { data, error } = await db.rpc("save_exam", {
      p_title: title,
      p_subject: subject,
      p_unit_name: String(body.unit ?? "").trim(),
      p_active: Boolean(body.active ?? true),
      p_retake_policy: policy,
      p_problem_pdf_path: pdfPath,
      p_problem_pdf_name: pdfPath ? String(body.problemName ?? "").trim() : "",
      p_created_by: user.id,
      p_questions: questions,
    });
    if (error) {
      if (pdfPath) await db.storage.from(PDF_BUCKET).remove([pdfPath]);
      if (error.code === "23505") throw new Error("같은 이름의 시험이 이미 있습니다.");
      throw error;
    }
    return NextResponse.json({ id: data });
  } catch (e) {
    return fail(e);
  }
}
