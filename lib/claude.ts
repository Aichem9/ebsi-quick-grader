import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { extractJson, normalizeQuestions } from "./parse";

type Pdfs = { problem?: Uint8Array; answer?: Uint8Array; explanation?: Uint8Array };

export function claudeEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function parseExamWithClaude(pdfs: Pdfs, subject: string) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY가 설정되지 않았습니다.");
  const model = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

  const content: Anthropic.ContentBlockParam[] = [];
  const map: string[] = [];
  const add = (data: Uint8Array | undefined, label: string) => {
    if (!data) return;
    content.push({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: Buffer.from(data).toString("base64") },
    });
    map.push(`${map.length + 1}번째 PDF는 ${label}`);
  };
  add(pdfs.problem, "학생이 풀 문제지");
  add(pdfs.answer, "교사가 제공한 정답표");
  add(pdfs.explanation, "교사가 제공한 해설");
  if (!content.length) throw new Error("분석할 PDF가 없습니다.");

  content.push({
    type: "text",
    text: `과목은 '${subject}'입니다. 자료 구성은 다음과 같습니다: ${map.join("; ")}.
제공된 정답표와 해설은 문제를 직접 푼 결과보다 우선하는 권위 있는 자료입니다.
정답표가 없다면 문제를 직접 풀어 정답을 만들되, 불확실한 문항의 해설 앞에 '[교사 확인 필요]'를 붙이세요.
해설 자료가 없다면 각 문항의 핵심 풀이를 한국어로 간결하게 작성하세요.
문제지가 없고 해설 자료도 없다면 해설을 추측하지 말고 빈 문자열로 두세요.
반드시 아래 구조의 JSON 하나만 출력하세요. 마크다운 코드 블록은 쓰지 마세요.
{"title": "시험명", "subject": "${subject}", "unit": "단원명",
 "questions": [{"number": 1, "correct_answer": 1, "explanation": "1번 해설"}]}
correct_answer는 반드시 1~5의 정수여야 하며, 문항 번호는 1부터 연속되어야 합니다.
수식은 가능한 한 읽기 쉬운 일반 텍스트로 보존하세요.`,
  });

  const client = new Anthropic({ apiKey });
  const message = await client.messages.create({
    model,
    max_tokens: 12000,
    messages: [{ role: "user", content }],
  });
  const text = message.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");
  const parsed = extractJson(text);
  return {
    title: String(parsed.title ?? "새 시험").trim(),
    subject,
    unit: String(parsed.unit ?? "").trim(),
    questions: normalizeQuestions(parsed.questions),
    usage: { input_tokens: message.usage.input_tokens, output_tokens: message.usage.output_tokens },
  };
}
