"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Papa from "papaparse";
import { browserClient } from "@/lib/supabase/browser";
import { RETAKE_POLICIES, type Question } from "@/lib/grading";
import { SUBJECTS, sortSubjects } from "@/lib/subjects";

type ExamRow = {
  id: number;
  title: string;
  subject: string;
  unit_name: string;
  active: boolean;
  retake_policy: string;
  problem_pdf_name: string;
  question_count: number;
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const d = await r.json().catch(() => ({ error: `서버 오류(${r.status})` }));
  if (!r.ok) throw new Error(d.error || `서버 오류(${r.status})`);
  return d as T;
}

function msg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  const csv = "\uFEFF" + Papa.unparse(rows);
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

type Me = { email: string; name: string; status: string; isAdmin: boolean; claude: boolean };

export default function TeacherPage() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  const loadMe = useCallback(() => {
    fetch("/api/admin/me")
      .then(async (r) => setMe(r.ok ? await r.json() : null))
      .catch(() => setMe(null));
  }, []);
  useEffect(loadMe, [loadMe]);

  const logout = async () => {
    await browserClient().auth.signOut();
    setMe(null);
  };

  if (me === undefined) return <div className="info">확인 중입니다…</div>;
  if (me === null) return <Entry onDone={loadMe} />;
  if (me.status !== "approved") return <Waiting me={me} onLogout={logout} onRetry={loadMe} />;
  return <Dashboard me={me} onLogout={logout} />;
}

function Entry({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  return (
    <>
      <h1>🔐 교사 관리</h1>
      <div className="tabs" style={{ maxWidth: 460 }}>
        <button className={`tab ${mode === "login" ? "on" : ""}`} onClick={() => setMode("login")}>로그인</button>
        <button className={`tab ${mode === "register" ? "on" : ""}`} onClick={() => setMode("register")}>교사 등록</button>
      </div>
      {mode === "login" ? <Login onDone={onDone} /> : <Register onDone={() => setMode("login")} />}
    </>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await browserClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (error) return setError("이메일 또는 비밀번호가 올바르지 않습니다.");
    onDone();
  }

  return (
    <form className="card" onSubmit={login} style={{ maxWidth: 460 }}>
      <label>이메일</label>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
      <label>비밀번호</label>
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      {error && <div className="error">{error}</div>}
      <button className="btn primary full" disabled={busy}>{busy ? "로그인 중…" : "로그인"}</button>
      <p className="caption" style={{ marginTop: 12 }}>처음 쓰는 선생님은 「교사 등록」에서 계정을 만든 뒤 관리자 승인을 받는다.</p>
    </form>
  );
}

function Register({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ name: "", subject: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  async function register(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (form.password.length < 8) return setError("비밀번호는 8자 이상으로 정한다.");
    if (form.password !== form.confirm) return setError("비밀번호 확인이 일치하지 않는다.");
    setBusy(true);
    try {
      const d = await api<{ status: string }>("/api/teacher/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name, subject: form.subject, email: form.email, password: form.password }),
      });
      setDone(
        d.status === "approved"
          ? "등록되었습니다. 이미 승인된 이메일이므로 바로 로그인할 수 있습니다."
          : "등록 신청이 접수되었습니다. 관리자가 승인하면 로그인해 사용할 수 있습니다.",
      );
      setForm({ name: "", subject: "", email: "", password: "", confirm: "" });
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card" style={{ maxWidth: 460 }}>
        <div className="success">{done}</div>
        <button className="btn" onClick={onDone}>로그인 화면으로</button>
      </div>
    );
  }
  return (
    <form className="card" onSubmit={register} style={{ maxWidth: 460 }}>
      <div className="row">
        <div>
          <label>이름</label>
          <input type="text" value={form.name} onChange={set("name")} required />
        </div>
        <div>
          <label>담당 교과</label>
          <select value={form.subject} onChange={set("subject")} required>
            <option value="" disabled>선택</option>
            {["국어", "수학", "영어", "사회", "과학", "기타"].map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <label>이메일</label>
      <input type="email" value={form.email} onChange={set("email")} autoComplete="username" required />
      <label>비밀번호 (8자 이상)</label>
      <input type="password" value={form.password} onChange={set("password")} autoComplete="new-password" required />
      <label>비밀번호 확인</label>
      <input type="password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" required />
      {error && <div className="error">{error}</div>}
      <button className="btn primary full" disabled={busy}>{busy ? "등록 중…" : "등록 신청"}</button>
    </form>
  );
}

function Waiting({ me, onLogout, onRetry }: { me: Me; onLogout: () => void; onRetry: () => void }) {
  const text =
    me.status === "pending"
      ? "등록 신청이 접수되었습니다. 관리자가 승인하면 교사 화면을 사용할 수 있습니다."
      : me.status === "rejected"
        ? "등록이 승인되지 않았습니다. 관리자에게 문의하세요."
        : "교사 명단에 없는 계정입니다. 관리자에게 문의하세요.";
  return (
    <>
      <h1>🔐 교사 관리</h1>
      <div className="card" style={{ maxWidth: 520 }}>
        <p className="caption">{me.email}</p>
        <div className={me.status === "pending" ? "info" : "error"}>{text}</div>
        <div className="inline">
          <button className="btn" onClick={onRetry}>승인 여부 다시 확인</button>
          <button className="btn" onClick={onLogout}>로그아웃</button>
        </div>
      </div>
    </>
  );
}

const TABS = ["학급 분석", "CSV 일괄 입력", "시험 PDF 등록", "시험 설정", "교사 승인"] as const;

function Dashboard({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("학급 분석");
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [error, setError] = useState("");

  const reload = useCallback(() => {
    api<{ exams: ExamRow[] }>("/api/admin/exams")
      .then((d) => setExams(d.exams))
      .catch((e) => setError(msg(e)));
  }, []);
  useEffect(reload, [reload]);

  return (
    <>
      <div className="inline" style={{ justifyContent: "space-between" }}>
        <h1>📊 교사 관리</h1>
        <div className="inline">
          <span className="caption" style={{ margin: 0 }}>{me.name ? `${me.name} · ` : ""}{me.email}{me.isAdmin ? " · 관리자" : ""}</span>
          <button className="btn" onClick={onLogout}>로그아웃</button>
        </div>
      </div>
      <div className="tabs">
        {TABS.filter((t) => t !== "교사 승인" || me.isAdmin).map((t) => (
          <button key={t} className={`tab ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {error && <div className="error">{error}</div>}
      {tab === "학급 분석" && <AnalyticsTab exams={exams} />}
      {tab === "CSV 일괄 입력" && <CsvTab exams={exams} />}
      {tab === "시험 PDF 등록" && <RegisterTab claude={me.claude} onSaved={reload} />}
      {tab === "시험 설정" && <SettingsTab exams={exams} onChanged={reload} />}
      {tab === "교사 승인" && me.isAdmin && <TeachersTab me={me} />}
    </>
  );
}

function ExamPicker({ exams, value, onChange }: { exams: ExamRow[]; value: number | null; onChange: (id: number) => void }) {
  const subjects = useMemo(() => sortSubjects(exams.map((e) => e.subject)), [exams]);
  const current = exams.find((e) => e.id === value);
  const [subject, setSubject] = useState(current?.subject ?? subjects[0] ?? "");
  const list = useMemo(() => exams.filter((e) => e.subject === subject), [exams, subject]);

  useEffect(() => {
    if (!subjects.includes(subject) && subjects.length) setSubject(subjects[0]);
  }, [subjects, subject]);
  useEffect(() => {
    if (list.length && !list.some((e) => e.id === value)) onChange(list[0].id);
  }, [list, value, onChange]);

  if (!exams.length) return <div className="info">등록된 시험이 없습니다.</div>;
  return (
    <div className="row">
      <div>
        <label>과목 선택</label>
        <select value={subject} onChange={(e) => setSubject(e.target.value)}>
          {subjects.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <div>
        <label>시험 선택</label>
        <select value={value ?? ""} onChange={(e) => onChange(Number(e.target.value))}>
          {list.map((e) => <option key={e.id} value={e.id}>{e.title}{e.active ? "" : " (비공개)"}</option>)}
        </select>
      </div>
    </div>
  );
}

type Analytics = {
  exam: { title: string; subject: string };
  summary: { count: number; mean: number; max: number; min: number } | null;
  students: { class_name: string; student_code: string; score: number; correct_count: number; submitted_at: string }[];
  items: { number: number; correct_answer: number; responders: number; wrong: number; wrong_rate: number }[];
  total_submissions: number;
};

function AnalyticsTab({ exams }: { exams: ExamRow[] }) {
  const [examId, setExamId] = useState<number | null>(null);
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!examId) return;
    setError("");
    api<Analytics>(`/api/admin/analytics?examId=${examId}`).then(setData).catch((e) => setError(msg(e)));
  }, [examId]);
  useEffect(load, [load]);

  const sorted = data ? [...data.items].sort((a, b) => b.wrong_rate - a.wrong_rate) : [];
  return (
    <>
      <ExamPicker exams={exams} value={examId} onChange={setExamId} />
      {error && <div className="error">{error}</div>}
      {data && !data.summary && <div className="info">아직 제출된 답안이 없습니다.</div>}
      {data?.summary && (
        <>
          <div className="inline" style={{ justifyContent: "flex-end", marginTop: 12 }}>
            <button className="btn" onClick={load}>새로고침</button>
          </div>
          <div className="metrics" style={{ marginTop: 12 }}>
            <div className="metric"><div className="k">응시자</div><div className="v">{data.summary.count}명</div></div>
            <div className="metric"><div className="k">평균</div><div className="v">{data.summary.mean.toFixed(1)}점</div></div>
            <div className="metric"><div className="k">최고</div><div className="v">{data.summary.max.toFixed(1)}점</div></div>
            <div className="metric"><div className="k">최저</div><div className="v">{data.summary.min.toFixed(1)}점</div></div>
          </div>
          <h2>문항별 오답률</h2>
          <div className="bars">
            {data.items.map((it) => (
              <div className="bar" key={it.number} title={`${it.number}번 오답률 ${it.wrong_rate}%`}>
                <div className="val">{it.wrong_rate ? Math.round(it.wrong_rate) : ""}</div>
                <div className="fill" style={{ height: `${it.wrong_rate * 0.85}%` }} />
                <div className="lbl">{it.number}</div>
              </div>
            ))}
          </div>
          <table style={{ marginTop: 12 }}>
            <thead><tr><th>문항</th><th>정답</th><th>응답자</th><th>오답자</th><th>오답률(%)</th></tr></thead>
            <tbody>
              {sorted.map((it) => (
                <tr key={it.number}>
                  <td>{it.number}</td><td>{it.correct_answer}</td><td>{it.responders}</td><td>{it.wrong}</td><td>{it.wrong_rate}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>학생별 결과</h2>
          <p className="caption">재응시 정책에 따라 학생마다 1건만 반영한다. 전체 제출 {data.total_submissions}건.</p>
          <table>
            <thead><tr><th>학급</th><th>응시코드</th><th>점수</th><th>정답 수</th><th>제출 시각</th></tr></thead>
            <tbody>
              {data.students.map((s) => (
                <tr key={`${s.class_name}-${s.student_code}`}>
                  <td>{s.class_name}</td><td>{s.student_code}</td><td>{Number(s.score).toFixed(1)}</td>
                  <td>{s.correct_count}</td><td>{new Date(s.submitted_at).toLocaleString("ko-KR")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            className="btn"
            style={{ marginTop: 12 }}
            onClick={() =>
              downloadCsv(
                `${data.exam.title}_결과.csv`,
                data.students.map((s) => ({
                  과목: data.exam.subject,
                  시험: data.exam.title,
                  학급: s.class_name,
                  응시코드: s.student_code,
                  점수: s.score,
                  정답수: s.correct_count,
                  제출시각: new Date(s.submitted_at).toLocaleString("ko-KR"),
                })),
              )
            }
          >
            학생별 결과 CSV 다운로드
          </button>
        </>
      )}
    </>
  );
}

function CsvTab({ exams }: { exams: ExamRow[] }) {
  const [examId, setExamId] = useState<number | null>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const exam = exams.find((e) => e.id === examId);

  function template() {
    if (!exam) return;
    const row: Record<string, string | number> = { class_name: "2-3", student_code: "2301" };
    for (let i = 1; i <= exam.question_count; i++) row[`q${i}`] = 1;
    downloadCsv("학생답안_입력양식.csv", [row]);
  }

  function read(file: File) {
    setError("");
    setDone("");
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (r) => setRows(r.data),
      error: (e) => setError(`CSV를 읽지 못했습니다: ${e.message}`),
    });
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const d = await api<{ success: number; errors: string[] }>("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId, rows }),
      });
      setDone(`${d.success}명의 답안을 저장했습니다.`);
      if (d.errors.length) setError(d.errors.slice(0, 20).join("\n"));
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ExamPicker exams={exams} value={examId} onChange={(id) => { setExamId(id); setRows([]); }} />
      <p className="caption" style={{ marginTop: 16 }}>열 이름: class_name, student_code, q1, q2, … (답은 1~5 숫자)</p>
      <div className="inline">
        <button className="btn" onClick={template} disabled={!exam}>입력 양식 CSV 다운로드</button>
        <input type="file" accept=".csv" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
      </div>
      {!!rows.length && (
        <>
          <p className="caption" style={{ marginTop: 12 }}>{rows.length}행을 읽었다. 처음 5행:</p>
          <table>
            <thead><tr>{Object.keys(rows[0]).map((k) => <th key={k}>{k}</th>)}</tr></thead>
            <tbody>
              {rows.slice(0, 5).map((r, i) => (
                <tr key={i}>{Object.keys(rows[0]).map((k) => <td key={k}>{r[k]}</td>)}</tr>
              ))}
            </tbody>
          </table>
          <button className="btn primary" style={{ marginTop: 12 }} onClick={save} disabled={busy}>
            {busy ? "저장 중…" : "일괄 채점하여 저장"}
          </button>
        </>
      )}
      {done && <div className="success">{done}</div>}
      {error && <div className="error">{error}</div>}
    </>
  );
}

type Draft = { title: string; subject: string; unit: string; questions: Question[]; problemPath?: string; problemName?: string; usage?: { input_tokens: number; output_tokens: number } };

function RegisterTab({ claude, onSaved }: { claude: boolean; onSaved: () => void }) {
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [files, setFiles] = useState<{ problem?: File; answer?: File; explanation?: File }>({});
  const [useClaude, setUseClaude] = useState(claude);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [policy, setPolicy] = useState("latest");
  const [publish, setPublish] = useState(true);

  const hasPdf = Boolean(files.problem || files.answer || files.explanation);
  const canAnalyze = hasPdf && (useClaude || Boolean(files.answer));

  async function analyze() {
    setBusy("PDF를 올리고 있습니다…");
    setError("");
    setDone("");
    setDraft(null);
    try {
      const total = Object.values(files).reduce((s, f) => s + (f?.size ?? 0), 0);
      if (total > 32 * 1024 * 1024) throw new Error("PDF 전체 용량이 32MB를 넘습니다. 파일을 나누어 주세요.");
      const kinds = (Object.keys(files) as (keyof typeof files)[]).filter((k) => files[k]);
      const { uploads } = await api<{ uploads: Record<string, { path: string; token: string }> }>("/api/admin/upload-urls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kinds }),
      });
      const storage = browserClient().storage.from("exam-pdfs");
      const paths: Record<string, string> = {};
      for (const kind of kinds) {
        const { path, token } = uploads[kind];
        const { error } = await storage.uploadToSignedUrl(path, token, files[kind]!, { contentType: "application/pdf" });
        if (error) throw error;
        paths[kind] = path;
      }
      setBusy(useClaude ? "Claude가 PDF를 분석하고 있습니다(1~3분)…" : "정답 PDF를 읽고 있습니다…");
      const parsed = await api<Draft>("/api/admin/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths, subject, useClaude }),
      });
      const fallbackTitle = (files.problem ?? files.answer)?.name.replace(/\.pdf$/i, "") ?? "새 시험";
      setDraft({
        ...parsed,
        title: useClaude ? parsed.title : fallbackTitle,
        subject,
        problemPath: paths.problem,
        problemName: files.problem?.name,
      });
    } catch (e) {
      setError(`분석하지 못했습니다: ${msg(e)}`);
    } finally {
      setBusy("");
    }
  }

  async function save() {
    if (!draft) return;
    setBusy("저장하고 있습니다…");
    setError("");
    try {
      await api("/api/admin/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draft.title,
          subject: draft.subject,
          unit: draft.unit,
          questions: draft.questions,
          retakePolicy: policy,
          active: publish,
          problemPath: draft.problemPath,
          problemName: draft.problemName,
        }),
      });
      setDraft(null);
      setFiles({});
      setDone("시험을 저장했습니다.");
      onSaved();
    } catch (e) {
      setError(`저장하지 못했습니다: ${msg(e)}`);
    } finally {
      setBusy("");
    }
  }

  const setQ = (i: number, patch: Partial<Question>) =>
    draft && setDraft({ ...draft, questions: draft.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) });

  return (
    <>
      <p>과목을 고르고 가진 자료를 올린다. 채점만 할 때는 정답 PDF만 있어도 된다.</p>
      <label>시험 과목</label>
      <select value={subject} onChange={(e) => setSubject(e.target.value)}>
        {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
      </select>
      {(["problem", "answer", "explanation"] as const).map((k) => (
        <div key={k}>
          <label>{{ problem: "문제 PDF (선택, 학생에게 공개)", answer: "정답 PDF (채점에 필요)", explanation: "해설 PDF (선택)" }[k]}</label>
          <input type="file" accept="application/pdf" onChange={(e) => setFiles({ ...files, [k]: e.target.files?.[0] })} />
        </div>
      ))}
      <div className="check">
        <input id="useClaude" type="checkbox" checked={useClaude} disabled={!claude} onChange={(e) => setUseClaude(e.target.checked)} />
        <label htmlFor="useClaude" style={{ margin: 0 }}>Claude로 수식·표까지 분석 (정답 PDF가 없으면 Claude가 직접 문제를 푼다)</label>
      </div>
      {!claude && <p className="caption">Claude 사용 안 함: 서버에 ANTHROPIC_API_KEY가 설정되지 않았다.</p>}
      <button className="btn primary" onClick={analyze} disabled={!canAnalyze || Boolean(busy)}>PDF 분석</button>
      {busy && <div className="info">{busy}</div>}
      {error && <div className="error">{error}</div>}
      {done && <div className="success">{done}</div>}

      {draft && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>추출 결과 검토</h2>
          {draft.usage && (
            <p className="caption">
              이번 분석 사용량: 입력 {draft.usage.input_tokens.toLocaleString()} 토큰, 출력 {draft.usage.output_tokens.toLocaleString()} 토큰
            </p>
          )}
          <label>시험명</label>
          <input type="text" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <div className="row">
            <div>
              <label>과목</label>
              <select value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })}>
                {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label>단원</label>
              <input type="text" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} />
            </div>
          </div>
          <table style={{ marginTop: 16 }}>
            <thead><tr><th style={{ width: 60 }}>문항</th><th style={{ width: 90 }}>정답</th><th>해설</th></tr></thead>
            <tbody>
              {draft.questions.map((q, i) => (
                <tr key={q.number}>
                  <td>{q.number}번</td>
                  <td>
                    <select value={q.correct_answer} onChange={(e) => setQ(i, { correct_answer: Number(e.target.value) })}>
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </td>
                  <td><textarea value={q.explanation} onChange={(e) => setQ(i, { explanation: e.target.value })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row">
            <div>
              <label>재응시 정책</label>
              <select value={policy} onChange={(e) => setPolicy(e.target.value)}>
                {RETAKE_POLICIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            <div className="check" style={{ marginTop: 34 }}>
              <input id="publish" type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
              <label htmlFor="publish" style={{ margin: 0 }}>저장 후 학생에게 바로 공개</label>
            </div>
          </div>
          <div className="warn">Claude가 문제만 보고 만든 정답은 반드시 원문과 대조해 확인한 뒤 공개한다.</div>
          <button className="btn primary" onClick={save} disabled={Boolean(busy)}>검토한 시험 저장</button>
        </div>
      )}
    </>
  );
}

function SettingsTab({ exams, onChanged }: { exams: ExamRow[]; onChanged: () => void }) {
  const [examId, setExamId] = useState<number | null>(null);
  const exam = exams.find((e) => e.id === examId);
  const [active, setActive] = useState(true);
  const [policy, setPolicy] = useState("latest");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (exam) {
      setActive(exam.active);
      setPolicy(exam.retake_policy);
      setNote("");
      setError("");
    }
  }, [exam]);

  async function save() {
    try {
      await api(`/api/admin/exams/${examId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active, retakePolicy: policy }),
      });
      setNote("설정을 저장했습니다.");
      onChanged();
    } catch (e) {
      setError(msg(e));
    }
  }

  async function remove() {
    if (!exam || !confirm(`'${exam.title}' 시험과 모든 제출 기록을 삭제한다. 되돌릴 수 없다. 계속할까?`)) return;
    try {
      await api(`/api/admin/exams/${examId}`, { method: "DELETE" });
      setNote("시험을 삭제했습니다.");
      setExamId(null);
      onChanged();
    } catch (e) {
      setError(msg(e));
    }
  }

  return (
    <>
      <ExamPicker exams={exams} value={examId} onChange={setExamId} />
      {exam && (
        <div className="card">
          <p className="caption">{exam.question_count}문항 · 문제 PDF {exam.problem_pdf_name || "없음"}</p>
          <div className="check">
            <input id="active" type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <label htmlFor="active" style={{ margin: 0 }}>학생 화면에 시험 공개</label>
          </div>
          <label>재응시 정책</label>
          <select value={policy} onChange={(e) => setPolicy(e.target.value)}>
            {RETAKE_POLICIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
          <div className="inline" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={save}>설정 저장</button>
            <button className="btn" onClick={remove}>시험 삭제</button>
          </div>
        </div>
      )}
      {note && <div className="success">{note}</div>}
      {error && <div className="error">{error}</div>}
    </>
  );
}

type TeacherInfo = {
  email: string;
  name: string;
  subject: string;
  status: "pending" | "approved" | "rejected";
  is_admin: boolean;
  created_at: string;
  approved_by: string | null;
  registered: boolean;
};

const STATUS_LABEL = { pending: "승인 대기", approved: "승인", rejected: "거절" };

function TeachersTab({ me }: { me: Me }) {
  const [list, setList] = useState<TeacherInfo[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<{ teachers: TeacherInfo[] }>("/api/admin/teachers")
      .then((d) => setList(d.teachers))
      .catch((e) => setError(msg(e)));
  }, []);
  useEffect(load, [load]);

  async function patch(email: string, body: Record<string, unknown>) {
    setError("");
    try {
      await api(`/api/admin/teachers/${encodeURIComponent(email)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      load();
    } catch (e) {
      setError(msg(e));
    }
  }

  async function remove(t: TeacherInfo) {
    if (!confirm(`${t.name || t.email} 선생님의 등록과 로그인 계정을 삭제한다. 계속할까?`)) return;
    setError("");
    try {
      await api(`/api/admin/teachers/${encodeURIComponent(t.email)}`, { method: "DELETE" });
      load();
    } catch (e) {
      setError(msg(e));
    }
  }

  const pending = list.filter((t) => t.status === "pending");
  return (
    <>
      <div className="inline" style={{ justifyContent: "space-between" }}>
        <p className="caption" style={{ margin: 0 }}>
          승인 대기 {pending.length}명 · 전체 {list.length}명
        </p>
        <button className="btn" onClick={load}>새로고침</button>
      </div>
      {error && <div className="error">{error}</div>}
      <table style={{ marginTop: 12 }}>
        <thead>
          <tr><th>이름</th><th>교과</th><th>이메일</th><th>신청일</th><th>상태</th><th>관리</th></tr>
        </thead>
        <tbody>
          {list.map((t) => (
            <tr key={t.email} className={t.status === "pending" ? "pending" : ""}>
              <td>{t.name || "-"}{t.is_admin && <span className="badge">관리자</span>}</td>
              <td>{t.subject || "-"}</td>
              <td>{t.email}{!t.registered && <div className="caption" style={{ margin: 0 }}>계정 미생성</div>}</td>
              <td>{new Date(t.created_at).toLocaleDateString("ko-KR")}</td>
              <td><span className={`status ${t.status}`}>{STATUS_LABEL[t.status]}</span></td>
              <td>
                <div className="inline" style={{ gap: 6 }}>
                  {t.status !== "approved" && (
                    <button className="btn primary sm" onClick={() => patch(t.email, { status: "approved" })}>승인</button>
                  )}
                  {t.status !== "rejected" && t.email !== me.email && (
                    <button className="btn sm" onClick={() => patch(t.email, { status: "rejected" })}>
                      {t.status === "approved" ? "승인 취소" : "거절"}
                    </button>
                  )}
                  {t.status === "approved" && t.email !== me.email && (
                    <button className="btn sm" onClick={() => patch(t.email, { isAdmin: !t.is_admin })}>
                      {t.is_admin ? "관리자 해제" : "관리자 지정"}
                    </button>
                  )}
                  {t.email !== me.email && <button className="btn sm" onClick={() => remove(t)}>삭제</button>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
