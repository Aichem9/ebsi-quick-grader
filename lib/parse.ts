// 정답·해설 PDF 텍스트에서 문항 정보를 뽑는다. Claude를 쓰지 않을 때의 방법이다.

import type { Question } from "./grading.ts";

const CIRCLED: Record<string, number> = { "①": 1, "②": 2, "③": 3, "④": 4, "⑤": 5 };
const CONTROL_CHARS = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;

export function parseAnswerText(text: string): Question[] {
  // 일부 브라우저 생성 PDF는 글자 사이에 U+0001 같은 제어문자를 넣는다.
  const clean = text.replace(CONTROL_CHARS, " ");
  // 원문자(①~⑤) 뒤에는 바로 다음 문항 번호가 붙어 나오기도 한다(예: "1 : ④2 : ①").
  const pattern = /(?<!\d)(\d{1,3})\s*(?::|[.)]|번)\s*(?:([①②③④⑤])|([1-5])(?!\d))/g;
  const found = new Map<number, number>();
  for (const match of clean.matchAll(pattern)) {
    const number = Number(match[1]);
    const answer = match[2] ? CIRCLED[match[2]] : Number(match[3]);
    if (answer >= 1 && answer <= 5) found.set(number, answer);
  }
  if (!found.size) {
    throw new Error("정답 PDF에서 '1:①' 형태의 정답을 찾지 못했습니다.");
  }
  const numbers = [...found.keys()].sort((a, b) => a - b);
  const max = numbers[numbers.length - 1];
  if (numbers.length !== max || numbers[0] !== 1) {
    throw new Error("추출된 문항 번호가 연속적이지 않습니다. 결과를 직접 확인하세요.");
  }
  return numbers.map((n) => ({ number: n, correct_answer: found.get(n)!, explanation: "" }));
}

export function parseExplanations(text: string): Record<number, string> {
  const clean = text.replace(CONTROL_CHARS, " ");
  const matches = [...clean.matchAll(/(\d{1,3})\s*번\s*문제\s*해설/g)];
  const result: Record<number, string> = {};
  matches.forEach((match, i) => {
    const start = match.index! + match[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index! : clean.length;
    result[Number(match[1])] = clean.slice(start, end).trim();
  });
  return result;
}

export function extractJson(text: string): Record<string, unknown> {
  const cleaned = text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("Claude 응답에서 JSON을 찾지 못했습니다.");
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

export function normalizeQuestions(raw: unknown): Question[] {
  if (!Array.isArray(raw) || !raw.length) throw new Error("문항 목록이 비어 있습니다.");
  const questions = raw
    .map((item) => {
      const q = item as Record<string, unknown>;
      return {
        number: Number(q.number),
        correct_answer: Number(q.correct_answer),
        explanation: String(q.explanation ?? "").trim(),
      };
    })
    .sort((a, b) => a.number - b.number);
  questions.forEach((q, i) => {
    if (q.number !== i + 1) throw new Error("문항 번호는 1번부터 연속되어야 합니다.");
    if (!(q.correct_answer >= 1 && q.correct_answer <= 5)) {
      throw new Error(`${q.number}번 정답은 1~5 중 하나여야 합니다.`);
    }
  });
  return questions;
}
