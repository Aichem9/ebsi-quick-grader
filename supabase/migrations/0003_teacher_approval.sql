-- 교사 자가 등록 + 관리자 승인.
-- 교사가 등록하면 status = 'pending'. 관리자(is_admin)가 승인해야 교사 화면을 쓸 수 있다.
alter table public.teachers
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  add column if not exists is_admin boolean not null default false,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by text;

create unique index if not exists teachers_user_id_key on public.teachers(user_id) where user_id is not null;

-- 첫 관리자 지정(이메일은 학교에 맞게 바꾼다).
update public.teachers
set status = 'approved', is_admin = true, approved_at = now(), approved_by = 'system'
where email = 'ssac9@inchang.sen.hs.kr';
