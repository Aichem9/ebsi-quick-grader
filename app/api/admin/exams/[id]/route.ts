import { NextResponse } from "next/server";
import { adminClient, PDF_BUCKET } from "@/lib/supabase/admin";
import { fail, requireTeacher } from "@/lib/auth";
import { RETAKE_POLICIES } from "@/lib/grading";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { denied } = await requireTeacher();
  if (denied) return denied;
  try {
    const { id } = await params;
    const db = adminClient();
    const { data, error } = await db
      .from("exams")
      .select("id, title, subject, unit_name, active, retake_policy, questions(number, correct_answer, explanation)")
      .eq("id", Number(id))
      .single();
    if (error) throw error;
    data.questions.sort((a, b) => a.number - b.number);
    return NextResponse.json({ exam: data });
  } catch (e) {
    return fail(e, 404);
  }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { denied } = await requireTeacher();
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await req.json();
    const policy = String(body.retakePolicy);
    if (!RETAKE_POLICIES.some((p) => p.value === policy)) throw new Error("지원하지 않는 재응시 정책입니다.");
    const db = adminClient();
    const { error } = await db
      .from("exams")
      .update({ active: Boolean(body.active), retake_policy: policy })
      .eq("id", Number(id));
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

// 시험 삭제(제출 기록과 문제 PDF도 함께 지운다).
export async function DELETE(_req: Request, { params }: Ctx) {
  const { denied } = await requireTeacher();
  if (denied) return denied;
  try {
    const { id } = await params;
    const db = adminClient();
    const { data: exam } = await db.from("exams").select("problem_pdf_path").eq("id", Number(id)).single();
    const { error } = await db.from("exams").delete().eq("id", Number(id));
    if (error) throw error;
    if (exam?.problem_pdf_path) await db.storage.from(PDF_BUCKET).remove([exam.problem_pdf_path]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
