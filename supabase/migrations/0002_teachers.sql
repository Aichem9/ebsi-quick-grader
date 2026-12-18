-- 교사 허용 목록. 여기에 이메일이 있는 로그인 사용자만 교사 화면과 교사 API를 쓸 수 있다.
-- 교사 추가 예: insert into public.teachers(email, name, subject) values ('teacher@school.kr', '홍길동', '국어');
create table if not exists public.teachers (
  email text primary key check (email = lower(email)),
  name text not null default '',
  subject text not null default '',
  created_at timestamptz not null default now()
);
alter table public.teachers enable row level security;
