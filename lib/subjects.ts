export const SUBJECTS = [
  "국어",
  "수학(대수)",
  "수학(미적분Ⅰ)",
  "수학(확률과 통계)",
  "영어",
  "통합사회",
  "통합과학",
  "물리학1",
  "물리학2",
  "화학1",
  "화학2",
  "생명과학1",
  "지구과학1",
  "생활과 윤리",
  "사회문화",
  "한국지리",
  "윤리와 사상",
];

export function sortSubjects(subjects: string[]) {
  const known = SUBJECTS.filter((s) => subjects.includes(s));
  const other = [...new Set(subjects.filter((s) => !SUBJECTS.includes(s)))].sort();
  return [...known, ...other];
}
