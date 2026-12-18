"use client";

import { useEffect, useMemo, useState } from "react";
import { circled, type Detail } from "@/lib/grading";
import { sortSubjects } from "@/lib/subjects";

type Exam = {
  id: number;
  title: string;
  subject: string;
  unit_name: string;
  has_pdf: boolean;
  question_count: number;
};

type Result = {
  score: number;
  correct_count: number;
  question_count: number;
  attempt: number;
  exam_title: string;
  details: Detail[];
};

export default function StudentPage() {
  const [exams, setExams] = useState<Exam[] | null>(null);
  const [subject, setSubject] = useState("");
  const [examId, setExamId] = useState<number | null>(null);
  const [className, setClassName] = useState("");
  const [studentCode, setStudentCode] = useState("");
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    fetch("/api/exams")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setExams(d.exams);
      })
      .catch((e) => setError(`시험 목록을 불러오지 못했습니다: ${e.message}`));
  }, []);

  const subjects = useMemo(() => sortSubjects((exams ?? []).map((e) => e.subject)), [exams]);
  useEffect(() => {
    if (subjects.length && !subjects.includes(subject)) setSubject(subjects[0]);
  }, [subjects, subject]);

  const subjectExams = useMemo(() => (exams ?? []).filter((e) => e.subject === subject), [exams, subject]);
  useEffect(() => {
    if (subjectExams.length && !subjectExams.some((e) => e.id === examId)) {
      setExamId(subjectExams[0].id);
    }
  }, [subjectExams, examId]);

  const exam = subjectExams.find((e) => e.id === examId);
  useEffect(() => {
    setAnswers({});
    setResult(null);
    setError("");
  }, [examId]);

  async function submit() {
    if (!exam) return;
    setError("");
    const missing = Array.from({ length: exam.question_count }, (_, i) => i + 1).filter((n) => !answers[n]);
    if (!className.trim() || !studentCode.trim()) return setError("학급과 응시코드를 모두 입력하세요.");
    if (missing.length) return setError(`답하지 않은 문항: ${missing.join(", ")}번`);
    setBusy(true);
    try {
      const r = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId: exam.id, className, studentCode, answers }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setResult(d);
      setTimeout(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>📝 EBSi 기출 문항 바로채점</h1>
      <p className="caption">
        선생님이 만들어 주신 시험만 응시할 수 있으며, 학급·응시코드와 답안만 입력하면 바로 채점됩니다. 이름은 저장하지 않습니다.
      </p>

      {exams === null && !error && <div className="info">시험 목록을 불러오는 중입니다…</div>}
      {exams?.length === 0 && <div className="info">공개된 시험이 없습니다.</div>}

      {!!exams?.length && (
        <>
          <label>과목 선택</label>
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            {subjects.map((s) => <option key={s}>{s}</option>)}
          </select>
          <label>시험 선택</label>
          <select value={examId ?? ""} onChange={(e) => setExamId(Number(e.target.value))}>
            {subjectExams.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
        </>
      )}

      {exam && (
        <>
          <div className="info">
            {exam.subject}{exam.unit_name ? ` · ${exam.unit_name}` : ""} · 총 {exam.question_count}문항
          </div>
          {exam.has_pdf ? (
            <a className="btn" href={`/api/exams/${exam.id}/pdf`} target="_blank" rel="noreferrer">📄 문제 PDF 열기·다운로드</a>
          ) : (
            <p className="caption">이 시험에는 문제 PDF가 등록되지 않았습니다. 선생님이 나눠 준 문제지를 이용하세요.</p>
          )}

          <div className="card">
            <div className="row">
              <div>
                <label>학급</label>
                <input type="text" placeholder="예: 2-3" value={className} onChange={(e) => setClassName(e.target.value)} />
              </div>
              <div>
                <label>응시코드</label>
                <input type="text" placeholder="예: 2307" value={studentCode} onChange={(e) => setStudentCode(e.target.value)} />
              </div>
            </div>
            <h2>답안 입력</h2>
            <div className="q-grid">
              {Array.from({ length: exam.question_count }, (_, i) => i + 1).map((n) => (
                <div className="q-item" key={n}>
                  <div className="num">{n}번</div>
                  <div className="choices">
                    {[1, 2, 3, 4, 5].map((c) => (
                      <button
                        type="button"
                        key={c}
                        className={`choice ${answers[n] === c ? "on" : ""}`}
                        onClick={() => setAnswers({ ...answers, [n]: c })}
                        aria-pressed={answers[n] === c}
                      >
                        {circled(c)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {error && <div className="error">{error}</div>}
            <button className="btn primary full" onClick={submit} disabled={busy}>
              {busy ? "채점 중…" : "답안 제출 및 채점"}
            </button>
          </div>
        </>
      )}
      {!exam && error && <div className="error">{error}</div>}

      {result && (
        <section id="result">
          <h2>채점 결과</h2>
          <div className="metrics three">
            <div className="metric"><div className="k">점수</div><div className="v">{result.score.toFixed(1)}점</div></div>
            <div className="metric"><div className="k">정답 수</div><div className="v">{result.correct_count}/{result.question_count}</div></div>
            <div className="metric"><div className="k">응시 횟수</div><div className="v">{result.attempt}회</div></div>
          </div>
          <table style={{ marginTop: 16 }}>
            <thead><tr><th>문항</th><th>내 답</th><th>정답</th><th>결과</th></tr></thead>
            <tbody>
              {result.details.map((d) => (
                <tr key={d.question_number} className={d.is_correct ? "" : "bad"}>
                  <td>{d.question_number}</td>
                  <td>{circled(d.selected_answer)}</td>
                  <td>{circled(d.correct_answer)}</td>
                  <td>{d.is_correct ? "정답" : "오답"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {result.details.some((d) => !d.is_correct) ? (
            <>
              <h2>오답 해설</h2>
              {result.details.filter((d) => !d.is_correct).map((d) => (
                <details key={d.question_number}>
                  <summary>
                    {d.question_number}번 · 내 답 {circled(d.selected_answer)} / 정답 {circled(d.correct_answer)}
                  </summary>
                  <p style={{ whiteSpace: "pre-wrap" }}>{d.explanation || "등록된 해설이 없습니다."}</p>
                </details>
              ))}
            </>
          ) : (
            <div className="success">모든 문항을 맞혔습니다!</div>
          )}
        </section>
      )}
    </>
  );
}
