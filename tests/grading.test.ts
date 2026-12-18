import { test } from "node:test";
import assert from "node:assert/strict";
import { pickSubmissions, scoreAnswers } from "../lib/grading.ts";
import { parseAnswerText, parseExplanations, normalizeQuestions } from "../lib/parse.ts";

const qs = [
  { number: 1, correct_answer: 4, explanation: "a" },
  { number: 2, correct_answer: 1, explanation: "b" },
];

test("scoreAnswers", () => {
  const r = scoreAnswers(qs, { 1: 4, 2: 2 });
  assert.equal(r.score, 50);
  assert.equal(r.correct_count, 1);
  assert.throws(() => scoreAnswers(qs, { 1: 4 }), /2번/);
});

test("pickSubmissions policies", () => {
  const rows = [
    { id: 1, class_name: "2-3", student_code: "1", score: 80, correct_count: 16, submitted_at: "2026-12-18T01:00:00Z" },
    { id: 2, class_name: "2-3", student_code: "1", score: 60, correct_count: 12, submitted_at: "2026-12-18T02:00:00Z" },
    { id: 3, class_name: "2-3", student_code: "2", score: 90, correct_count: 18, submitted_at: "2026-12-18T01:30:00Z" },
  ];
  assert.deepEqual(pickSubmissions(rows, "first").map((r) => r.id), [1, 3]);
  assert.deepEqual(pickSubmissions(rows, "latest").map((r) => r.id), [2, 3]);
  assert.deepEqual(pickSubmissions(rows, "best").map((r) => r.id), [1, 3]);
});

test("parseAnswerText handles the EBSi answer sheet layout", () => {
  const text = "2\n61218보강용통합과학2모의고사\n1 : ④2 : ①\n3 : ①4 : ②\n5 : ⑤6 : ①\n";
  const r = parseAnswerText(text);
  assert.deepEqual(r.map((q) => q.correct_answer), [4, 1, 1, 2, 5, 1]);
});

test("parseExplanations", () => {
  const m = parseExplanations("1번 문제 해설\n가나다\n2번 문제 해설\n라마바");
  assert.equal(m[1], "가나다");
  assert.equal(m[2], "라마바");
});

test("normalizeQuestions rejects gaps", () => {
  assert.throws(() => normalizeQuestions([{ number: 1, correct_answer: 1 }, { number: 3, correct_answer: 2 }]));
});
