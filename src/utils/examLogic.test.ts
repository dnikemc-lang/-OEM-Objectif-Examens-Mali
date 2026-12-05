import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRemainingSeconds,
  computeSubmissionTotals,
  gradeQuestionAnswer,
  normalizeStudentIdentity,
  parseQuestionsFromWordPaste,
} from './examLogic';

test('normalizeStudentIdentity normalizes accents, spacing, and case consistently', () => {
  const a = normalizeStudentIdentity({
    examId: 1,
    schoolId: 2,
    classId: 3,
    lastName: '  TRAORÉ ',
    firstName: 'Amadou  Bâ ',
  });
  const b = normalizeStudentIdentity({
    examId: 1,
    schoolId: 2,
    classId: 3,
    lastName: 'traore',
    firstName: 'amadou ba',
  });
  assert.equal(a, b);
  assert.equal(a, '1:2:3:traore:amadou ba');
});

test('gradeQuestionAnswer scores QCM single, QCM multiple, short answer, and flags essays for manual grading', () => {
  const q1 = {
    id: 10,
    type: 'qcm_single',
    points: 3,
    optionsJson: [
      { id: 'a', text: '1', isCorrect: false },
      { id: 'b', text: '2', isCorrect: true },
    ],
  };
  const q2 = {
    id: 11,
    type: 'qcm_multiple',
    points: 4,
    optionsJson: [
      { id: 'a', text: 'A', isCorrect: true },
      { id: 'b', text: 'B', isCorrect: true },
      { id: 'c', text: 'C', isCorrect: false },
    ],
  };
  const q3 = {
    id: 12,
    type: 'short_answer',
    points: 2,
    optionsJson: [],
    correctAnswerText: 'Bamako|District de Bamako',
  };
  const q4 = {
    id: 13,
    type: 'long_answer',
    points: 5,
    optionsJson: [],
    requiresManualGrading: true,
  };

  const r1 = gradeQuestionAnswer(q1, { questionId: 10, selectedOptionsJson: ['b'] });
  const r2 = gradeQuestionAnswer(q2, { questionId: 11, selectedOptionsJson: ['a', 'b'] });
  const r2Wrong = gradeQuestionAnswer(q2, { questionId: 11, selectedOptionsJson: ['a'] });
  const r3 = gradeQuestionAnswer(q3, { questionId: 12, selectedOptionsJson: [], textResponse: '  bamako ' });
  const r4 = gradeQuestionAnswer(q4, { questionId: 13, selectedOptionsJson: [], textResponse: 'Démonstration...' });

  assert.equal(r1.awardedPoints, 3);
  assert.equal(r2.awardedPoints, 4);
  assert.equal(r2Wrong.awardedPoints, 0);
  assert.equal(r3.awardedPoints, 2);
  assert.equal(r4.awardedPoints, null);
  assert.equal(r4.isAutoGraded, false);

  const totals = computeSubmissionTotals([q1, q2, q3, q4], [r1, r2, r3, r4]);
  assert.equal(totals.autoScore, 9);
  assert.equal(totals.maxScore, 14);
  assert.equal(totals.hasPendingManual, true);
});

test('computeRemainingSeconds respects earlier of student duration or server exam endTime', () => {
  const now = 1_700_000_000_000;
  const startedAt = now - 10 * 60 * 1000;
  const endSoon = now + 5 * 60 * 1000;

  assert.equal(
    computeRemainingSeconds({
      startedAtMs: startedAt,
      durationMinutes: 60,
      examEndTimeMs: endSoon,
      nowMs: now,
    }),
    300
  );

  assert.equal(
    computeRemainingSeconds({
      startedAtMs: startedAt,
      durationMinutes: 60,
      examEndTimeMs: now + 120 * 60 * 1000,
      nowMs: now,
    }),
    3000
  );
});

test('parseQuestionsFromWordPaste parses QCM, True/False, Short Answer, and Essay blocks', () => {
  const sample = `
1. Quelle est la capitale du Mali ? (2 pts)
A) Kayes
B) Bamako *
C) Sikasso

2. Le fleuve Niger traverse le Mali. (1.5 pts)
A) Vrai *
B) Faux

3. Calculez 12 x 12 (2 pts)
Réponse: 144

4. Rédigez une dissertation sur l'éducation numérique. (6 pts)
`;
  const parsed = parseQuestionsFromWordPaste(sample);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].type, 'qcm_single');
  assert.equal(parsed[0].points, 2);
  assert.equal(parsed[0].optionsJson[1].isCorrect, true);
  assert.equal(parsed[1].type, 'true_false');
  assert.equal(parsed[1].points, 1.5);
  assert.equal(parsed[2].type, 'short_answer');
  assert.equal(parsed[2].correctAnswerText, '144');
  assert.equal(parsed[3].type, 'long_answer');
  assert.equal(parsed[3].requiresManualGrading, true);
});
