-- EBSi 바로채점: 시험, 문항, 제출, 문항별 응답
-- 모든 테이블은 RLS를 켜고 정책을 두지 않는다.
-- 브라우저(anon 키)는 테이블에 직접 접근할 수 없고, Vercel 서버(service role 키)만 읽고 쓴다.
-- 그래서 학생이 브라우저에서 정답을 조회할 수 없다.

create table if not exists public.exams (
  id bigint generated always as identity primary key,
  title text not null unique,
  subject text not null,
  unit_name text not null default '',
  active boolean not null default true,
  retake_policy text not null default 'latest'
    check (retake_policy in ('first', 'latest', 'best', 'unlimited')),
  problem_pdf_path text,
  problem_pdf_name text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id bigint generated always as identity primary key,
  exam_id bigint not null references public.exams(id) on delete cascade,
  number int not null,
  correct_answer int not null check (correct_answer between 1 and 5),
  explanation text not null default '',
  unique (exam_id, number)
);

create table if not exists public.submissions (
  id bigint generated always as identity primary key,
  exam_id bigint not null references public.exams(id) on delete cascade,
  class_name text not null,
  student_code text not null,
  score numeric(5, 1) not null,
  correct_count int not null,
  submitted_at timestamptz not null default now()
);

create table if not exists public.responses (
  id bigint generated always as identity primary key,
  submission_id bigint not null references public.submissions(id) on delete cascade,
  question_number int not null,
  selected_answer int not null check (selected_answer between 1 and 5),
  is_correct boolean not null,
  unique (submission_id, question_number)
);

create index if not exists idx_questions_exam on public.questions(exam_id);
create index if not exists idx_submissions_exam on public.submissions(exam_id, submitted_at);
create index if not exists idx_submissions_student on public.submissions(exam_id, class_name, student_code);
create index if not exists idx_responses_submission on public.responses(submission_id);
create index if not exists idx_exams_created_by on public.exams(created_by);

alter table public.exams enable row level security;
alter table public.questions enable row level security;
alter table public.submissions enable row level security;
alter table public.responses enable row level security;

-- 시험과 문항을 한 번에 저장한다(중간에 실패하면 모두 취소).
create or replace function public.save_exam(
  p_title text,
  p_subject text,
  p_unit_name text,
  p_active boolean,
  p_retake_policy text,
  p_problem_pdf_path text,
  p_problem_pdf_name text,
  p_created_by uuid,
  p_questions jsonb
) returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_exam_id bigint;
begin
  insert into public.exams(title, subject, unit_name, active, retake_policy,
                           problem_pdf_path, problem_pdf_name, created_by)
  values (p_title, p_subject, p_unit_name, p_active, p_retake_policy,
          p_problem_pdf_path, coalesce(p_problem_pdf_name, ''), p_created_by)
  returning id into v_exam_id;

  insert into public.questions(exam_id, number, correct_answer, explanation)
  select v_exam_id, (q->>'number')::int, (q->>'correct_answer')::int,
         coalesce(q->>'explanation', '')
  from jsonb_array_elements(p_questions) as q;

  return v_exam_id;
end;
$$;

-- 제출과 문항별 응답을 한 번에 저장한다.
create or replace function public.save_submission(
  p_exam_id bigint,
  p_class_name text,
  p_student_code text,
  p_score numeric,
  p_correct_count int,
  p_responses jsonb
) returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into public.submissions(exam_id, class_name, student_code, score, correct_count)
  values (p_exam_id, p_class_name, p_student_code, p_score, p_correct_count)
  returning id into v_id;

  insert into public.responses(submission_id, question_number, selected_answer, is_correct)
  select v_id, (r->>'question_number')::int, (r->>'selected_answer')::int,
         (r->>'is_correct')::boolean
  from jsonb_array_elements(p_responses) as r;

  return v_id;
end;
$$;

revoke execute on function public.save_exam from public, anon, authenticated;
revoke execute on function public.save_submission from public, anon, authenticated;
grant execute on function public.save_exam to service_role;
grant execute on function public.save_submission to service_role;

-- 문제 PDF 보관함(비공개). 학생은 서버가 만든 임시 링크로만 연다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exam-pdfs', 'exam-pdfs', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;
