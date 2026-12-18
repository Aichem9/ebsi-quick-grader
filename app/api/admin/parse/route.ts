import { NextResponse } from "next/server";
import { adminClient, PDF_BUCKET } from "@/lib/supabase/admin";
import { fail, requireTeacher } from "@/lib/auth";
import { parseExamWithClaude } from "@/lib/claude";
import { parseAnswerText, parseExplanations } from "@/lib/parse";
import { pdfText } from "@/lib/pdf";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// 올린 PDF를 분석해 정답·해설 초안을 만든다. 저장은 교사 검토 뒤 별도로 한다.
export async function POST(req: Request) {
  const { user, denied } = await requireTeacher();
  if (denied) return denied;
  const db = adminClient();
  const body = await req.json();
  const paths: Record<string, string> = body.paths ?? {};
  try {
    for (const p of Object.values(paths)) {
      if (!p.startsWith(`tmp/${user.id}/`)) throw new Error("잘못된 PDF 경로입니다.");
    }
    const load = async (kind: string) => {
      if (!paths[kind]) return undefined;
      const { data, error } = await db.storage.from(PDF_BUCKET).download(paths[kind]);
      if (error || !data) throw error ?? new Error("PDF를 읽지 못했습니다.");
      return new Uint8Array(await data.arrayBuffer());
    };
    const problem = await load("problem");
    const answer = await load("answer");
    const explanation = await load("explanation");
    const subject = String(body.subject ?? "");

    if (body.useClaude) {
      const parsed = await parseExamWithClaude({ problem, answer, explanation }, subject);
      return NextResponse.json(parsed);
    }
    if (!answer) throw new Error("Claude를 쓰지 않을 때는 정답 PDF가 필요합니다.");
    const answerText = await pdfText(answer);
    const questions = parseAnswerText(answerText);
    if (explanation) {
      const map = parseExplanations(await pdfText(explanation));
      for (const q of questions) q.explanation = map[q.number] ?? "";
    }
    const title = answerText.split("\n").map((l) => l.trim()).find(Boolean) ?? "새 시험";
    return NextResponse.json({ title, subject, unit: "", questions });
  } catch (e) {
    return fail(e);
  } finally {
    // 정답·해설 PDF는 분석에만 쓰고 지운다. 문제 PDF는 저장할 때 시험 폴더로 옮긴다.
    const remove = [paths.answer, paths.explanation].filter(Boolean);
    if (remove.length) await db.storage.from(PDF_BUCKET).remove(remove);
  }
}
