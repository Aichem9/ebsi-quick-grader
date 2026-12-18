import { NextResponse } from "next/server";
import { adminClient, PDF_BUCKET } from "@/lib/supabase/admin";
import { fail } from "@/lib/auth";

export const dynamic = "force-dynamic";

// 공개된 시험의 문제 PDF를 10분짜리 임시 링크로 연다.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const db = adminClient();
    const { data: exam, error } = await db
      .from("exams")
      .select("problem_pdf_path, problem_pdf_name, active")
      .eq("id", Number(id))
      .single();
    if (error || !exam?.active || !exam.problem_pdf_path) {
      return NextResponse.json({ error: "문제 PDF가 없습니다." }, { status: 404 });
    }
    const { data, error: signError } = await db.storage
      .from(PDF_BUCKET)
      .createSignedUrl(exam.problem_pdf_path, 600, { download: exam.problem_pdf_name || true });
    if (signError || !data) throw signError ?? new Error("링크를 만들지 못했습니다.");
    return NextResponse.redirect(data.signedUrl);
  } catch (e) {
    return fail(e, 500);
  }
}
