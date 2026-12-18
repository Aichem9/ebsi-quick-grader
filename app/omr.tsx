"use client";

import type { Detail } from "@/lib/grading";

const PER_COLUMN = 10;

type Props = {
  count: number;
  answers: Record<number, number>;
  onMark?: (question: number, choice: number) => void;
  graded?: Detail[];
};

// OMR 답안지의 답란. 한 열에 10문항씩, 5문항마다 굵은 줄로 나눈다.
export function OmrAnswerGrid({ count, answers, onMark, graded }: Props) {
  const byNumber = new Map((graded ?? []).map((d) => [d.question_number, d]));
  const columns: number[][] = [];
  for (let start = 1; start <= count; start += PER_COLUMN) {
    columns.push(Array.from({ length: Math.min(PER_COLUMN, count - start + 1) }, (_, i) => start + i));
  }

  return (
    <div className="omr-grid">
      {columns.map((numbers) => (
        <div className="omr-col" key={numbers[0]}>
          <div className="omr-col-head">
            <span>문번</span>
            <span>답&nbsp;&nbsp;&nbsp;&nbsp;란</span>
          </div>
          {numbers.map((n) => {
            const d = byNumber.get(n);
            return (
              <div className={`omr-row ${n % 5 === 0 ? "group-end" : ""}`} key={n}>
                <div className="omr-num">
                  {n}
                  {d && <span className={`omr-grade ${d.is_correct ? "ok" : "no"}`} aria-label={d.is_correct ? "정답" : "오답"} />}
                </div>
                <div className="omr-bubbles" role="radiogroup" aria-label={`${n}번 답`}>
                  {[1, 2, 3, 4, 5].map((c) => {
                    const marked = answers[n] === c;
                    const isAnswer = d && d.correct_answer === c && !d.is_correct;
                    return (
                      <button
                        type="button"
                        key={c}
                        role="radio"
                        aria-checked={marked}
                        aria-label={`${n}번 ${c}`}
                        className={`bubble ${marked ? "marked" : ""} ${isAnswer ? "answer" : ""}`}
                        onClick={() => onMark?.(n, c)}
                        disabled={!onMark}
                      >
                        <span>{c}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

type SheetProps = Props & {
  title: string;
  subject: string;
  className: string;
  studentCode: string;
  onClassName?: (v: string) => void;
  onStudentCode?: (v: string) => void;
  footer?: React.ReactNode;
  score?: number;
};

// 시험지 머리(과목·시험명·학급·응시코드)와 타이밍 마크까지 갖춘 OMR 카드 전체.
export function OmrSheet(props: SheetProps) {
  const { title, subject, className, studentCode, onClassName, onStudentCode, footer, score } = props;
  const readOnly = !onClassName;
  return (
    <div className="omr-card">
      <div className="omr-timing" aria-hidden>
        {Array.from({ length: 24 }, (_, i) => <i key={i} />)}
      </div>
      <div className="omr-body">
        <div className="omr-top">
          <div className="omr-title">
            <div className="omr-kicker">컴퓨터용 답안지</div>
            <div className="omr-name">답&nbsp;&nbsp;안&nbsp;&nbsp;지</div>
            <div className="omr-exam">{title}</div>
          </div>
          {score !== undefined && (
            <div className="omr-score" aria-label={`점수 ${score}점`}>
              <b>{Number.isInteger(score) ? score : score.toFixed(1)}</b>
              <span>점</span>
            </div>
          )}
        </div>
        <div className="omr-fields">
          <div className="omr-field">
            <div className="omr-field-label">과&nbsp;&nbsp;목</div>
            <div className="omr-field-value">{subject}</div>
          </div>
          <label className="omr-field">
            <div className="omr-field-label">학&nbsp;&nbsp;급</div>
            <input
              className="omr-field-value"
              value={className}
              placeholder="예: 2-3"
              readOnly={readOnly}
              onChange={(e) => onClassName?.(e.target.value)}
            />
          </label>
          <label className="omr-field">
            <div className="omr-field-label">응시코드</div>
            <input
              className="omr-field-value"
              value={studentCode}
              placeholder="예: 2307"
              inputMode="numeric"
              readOnly={readOnly}
              onChange={(e) => onStudentCode?.(e.target.value)}
            />
          </label>
        </div>
        <OmrAnswerGrid {...props} />
        <div className="omr-notice">
          ※ 답란을 누르면 사인펜으로 칠한 것처럼 표시된다. 같은 칸을 다시 누르면 지워진다. 이름은 적지 않는다.
        </div>
        {footer}
      </div>
    </div>
  );
}
