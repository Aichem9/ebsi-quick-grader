// 채점과 재응시 정책 처리. 서버와 테스트에서 함께 쓴다.

export type RetakePolicy = "first" | "latest" | "best" | "unlimited";

export const RETAKE_POLICIES: { value: RetakePolicy; label: string }[] = [
  { value: "latest", label: "최근 제출 반영" },
  { value: "first", label: "최초 제출만 인정" },
  { value: "best", label: "최고 점수 반영" },
  { value: "unlimited", label: "연습 모드" },
];

export type Question = {
  number: number;
  correct_answer: number;
  explanation: string;
};

export type Detail = {
  question_number: number;
  selected_answer: number;
  correct_answer: number;
  is_correct: boolean;
  explanation: string;
};

export function scoreAnswers(questions: Question[], answers: Record<number, number>) {
  const items = [...questions].sort((a, b) => a.number - b.number);
  const missing = items.filter((q) => !answers[q.number]).map((q) => q.number);
  if (missing.length) {
    throw new Error(`답하지 않은 문항: ${missing.join(", ")}번`);
  }
  const details: Detail[] = items.map((q) => {
    const selected = Number(answers[q.number]);
    if (!(selected >= 1 && selected <= 5)) {
      throw new Error(`${q.number}번 답은 1~5 중 하나여야 합니다.`);
    }
    return {
      question_number: q.number,
      selected_answer: selected,
      correct_answer: q.correct_answer,
      is_correct: selected === q.correct_answer,
      explanation: q.explanation ?? "",
    };
  });
  const correct_count = details.filter((d) => d.is_correct).length;
  const score = Math.round((correct_count / items.length) * 1000) / 10;
  return { score, correct_count, details };
}

export type SubmissionRow = {
  id: number;
  class_name: string;
  student_code: string;
  score: number;
  correct_count: number;
  submitted_at: string;
};

// 학생(학급+응시코드)마다 정책에 맞는 제출 1건만 고른다.
export function pickSubmissions(rows: SubmissionRow[], policy: RetakePolicy): SubmissionRow[] {
  const groups = new Map<string, SubmissionRow[]>();
  for (const row of rows) {
    const key = `${row.class_name}\u0000${row.student_code}`;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  const time = (r: SubmissionRow) => new Date(r.submitted_at).getTime();
  const chosen: SubmissionRow[] = [];
  for (const list of groups.values()) {
    const sorted = [...list].sort((a, b) => {
      if (policy === "first") return time(a) - time(b) || a.id - b.id;
      if (policy === "best") {
        return Number(b.score) - Number(a.score) || time(b) - time(a) || b.id - a.id;
      }
      return time(b) - time(a) || b.id - a.id;
    });
    chosen.push(sorted[0]);
  }
  return chosen.sort((a, b) =>
    a.class_name.localeCompare(b.class_name) || a.student_code.localeCompare(b.student_code),
  );
}

export function circled(n: number) {
  return ["", "①", "②", "③", "④", "⑤"][n] ?? String(n);
}
