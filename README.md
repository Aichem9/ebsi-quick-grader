# EBSi 기출 문항 바로채점 (Next.js + Supabase + Vercel)

보강 시간 모의평가용 채점 앱이다. 교사가 EBSi 기출 문항으로 만든 시험(정답·해설 PDF)을 등록하면, 학생은 학급·응시코드와 답안만 입력해 바로 채점 결과와 오답 해설을 받는다. 교사는 학급 분석 화면에서 평균·최고·최저 점수와 문항별 오답률을 본다.

기존 Streamlit 앱(Aichem9/EBSitestNoh)을 옮긴 것이다. 결과를 Streamlit 서버의 SQLite 파일 대신 Supabase에 저장하므로 앱이 재시작되어도 기록이 사라지지 않는다.

## 구성

| 역할 | 사용 서비스 |
|---|---|
| 코드 | GitHub |
| 화면·서버(API) | Vercel (Next.js 15) |
| 시험·제출 기록 | Supabase Postgres |
| 문제 PDF | Supabase Storage (비공개 버킷 `exam-pdfs`) |
| 교사 로그인 | Supabase Auth (이메일·비밀번호) |
| PDF 분석(선택) | Claude API (서버에만 키 보관) |

보안 원칙:
- 모든 테이블에 RLS를 켜고 정책을 두지 않는다. 브라우저는 데이터베이스에 직접 접근할 수 없고 Vercel 서버만 service role 키로 읽고 쓴다. 그래서 학생이 정답을 미리 조회할 수 없다.
- 채점은 서버에서 한다. 정답과 해설은 학생이 제출한 뒤 결과에만 담긴다.
- 학생 이름은 저장하지 않는다(학급·응시코드만).

## 설치 순서

1. Supabase 프로젝트를 만들고 `supabase/migrations/`의 SQL 파일을 번호 순서대로 SQL Editor에서 실행한다.
2. 교사 계정은 앱에서 만든다. `/teacher`의 「교사 등록」에서 이름·교과·이메일·비밀번호(8자 이상)를 넣으면 `승인 대기` 상태로 등록된다. 관리자가 「교사 승인」 탭에서 승인해야 교사 화면을 쓸 수 있다.
   - 첫 관리자는 `0003_teacher_approval.sql` 맨 아래의 이메일로 지정한다(미리 승인·관리자 상태로 들어가 있어 등록하자마자 로그인된다).
   - 관리자는 다른 교사를 승인·거절·삭제하고 관리자로 지정할 수 있다.
   - Supabase > Authentication > Sign In / Providers에서 공개 회원가입(Allow new users to sign up)은 꺼도 된다. 교사 등록은 서버가 처리한다.
3. Vercel에서 이 저장소를 Import하고 `.env.example`의 환경 변수를 넣은 뒤 배포한다.
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase > Project Settings > API
   - `SUPABASE_SERVICE_ROLE_KEY`: 같은 화면의 secret(service_role) 키. 절대 공개하지 않는다.
   - `ANTHROPIC_API_KEY`(선택), `CLAUDE_MODEL`(기본값 `claude-sonnet-5-5`)

## 사용 방법

- 학생: `/`에서 과목·시험을 고르고 OMR 답안지에 학급·응시코드를 쓰고 답란을 마킹해 제출한다. 채점 결과도 OMR 답안지 위에 정답 O, 오답 빗금, 정답 칸 동그라미로 표시된다.
- 교사: `/teacher`에서 로그인한다.
  - 시험 PDF 등록: 정답 PDF(필수), 문제 PDF·해설 PDF(선택)를 올리고 분석 결과를 검토한 뒤 저장한다. PDF는 브라우저에서 Supabase Storage로 바로 올라가므로 Vercel의 요청 크기 제한(4.5MB)에 걸리지 않는다. 정답·해설 PDF는 분석 뒤 지운다.
  - 학급 분석: 응시자 수, 평균·최고·최저, 문항별 오답률, 학생별 결과 CSV.
  - CSV 일괄 입력: `class_name,student_code,q1,q2,…` 형식(종이 답안지 입력용).
  - 시험 설정: 공개 여부, 재응시 정책(최근·최초·최고·연습), 시험 삭제.
  - 교사 승인(관리자만): 등록 신청 승인·거절, 관리자 지정, 계정 삭제.

## 개발

```bash
npm install
cp .env.example .env.local   # 값 채우기
npm run dev
npm test                      # 채점·정답 추출 단위 테스트
```

## 알아둘 점

- Supabase 무료 프로젝트는 일주일가량 사용이 없으면 일시 정지된다. 방학 뒤에는 대시보드에서 다시 켠다.
- 문항당 정답은 하나(1~5)다. 정답이 둘인 문항은 세트에 넣지 않는다.
- 기출 문항 저작권은 시·도교육청·한국교육과정평가원, EBS 교재 문항은 EBS에 있다. 교내 수업용으로만 쓴다.
