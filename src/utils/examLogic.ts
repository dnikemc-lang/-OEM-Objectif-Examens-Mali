export type QuestionType =
  | 'qcm_single'
  | 'qcm_multiple'
  | 'true_false'
  | 'short_answer'
  | 'long_answer'
  | 'essay'
  | 'image_question'
  | 'student_photo';

export interface ParsedOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface GradeableQuestion {
  id: number;
  type: QuestionType | string;
  points: number;
  optionsJson: ParsedOption[];
  correctAnswerText?: string | null;
  requiresManualGrading?: boolean;
}

export interface StudentAnswerInput {
  questionId: number;
  selectedOptionsJson: string[];
  textResponse?: string | null;
  photoAssetId?: string | null;
}

export interface AutoGradeResult {
  questionId: number;
  awardedPoints: number | null;
  isAutoGraded: boolean;
}

export interface ParsedWordQuestion {
  prompt: string;
  type: QuestionType;
  points: number;
  optionsJson: ParsedOption[];
  correctAnswerText?: string;
  requiresManualGrading: boolean;
}

export function normalizeStudentIdentity(input: {
  examId: number;
  schoolId: number;
  classId: number;
  lastName: string;
  firstName: string;
}): string {
  const clean = (val: string) =>
    val
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
  return `${input.examId}:${input.schoolId}:${input.classId}:${clean(input.lastName)}:${clean(input.firstName)}`;
}

export function normalizeAnswerText(val: string | null | undefined): string {
  if (!val) return '';
  return val
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function gradeQuestionAnswer(
  question: GradeableQuestion,
  answer: StudentAnswerInput | undefined
): AutoGradeResult {
  const manualTypes = new Set(['long_answer', 'essay', 'student_photo']);
  const isManual = Boolean(question.requiresManualGrading) || manualTypes.has(question.type);

  if (!answer) {
    return {
      questionId: question.id,
      awardedPoints: isManual ? null : 0,
      isAutoGraded: !isManual,
    };
  }

  if (isManual) {
    return {
      questionId: question.id,
      awardedPoints: null,
      isAutoGraded: false,
    };
  }

  if (question.type === 'qcm_single' || question.type === 'true_false' || question.type === 'image_question') {
    if (question.optionsJson.length === 0 && question.correctAnswerText) {
      const expected = normalizeAnswerText(question.correctAnswerText);
      const actual = normalizeAnswerText(answer.textResponse);
      const match = expected.length > 0 && actual === expected;
      return {
        questionId: question.id,
        awardedPoints: match ? question.points : 0,
        isAutoGraded: true,
      };
    }

    const correctIds = question.optionsJson.filter((o) => o.isCorrect).map((o) => o.id);
    const selected = answer.selectedOptionsJson || [];
    const exactMatch =
      correctIds.length === 1 &&
      selected.length === 1 &&
      selected[0] === correctIds[0];

    return {
      questionId: question.id,
      awardedPoints: exactMatch ? question.points : 0,
      isAutoGraded: true,
    };
  }

  if (question.type === 'qcm_multiple') {
    const correctIds = new Set(question.optionsJson.filter((o) => o.isCorrect).map((o) => o.id));
    const selectedIds = new Set(answer.selectedOptionsJson || []);

    if (correctIds.size === 0) {
      return { questionId: question.id, awardedPoints: 0, isAutoGraded: true };
    }

    let exact = selectedIds.size === correctIds.size;
    if (exact) {
      for (const id of correctIds) {
        if (!selectedIds.has(id)) {
          exact = false;
          break;
        }
      }
    }

    return {
      questionId: question.id,
      awardedPoints: exact ? question.points : 0,
      isAutoGraded: true,
    };
  }

  if (question.type === 'short_answer') {
    const expected = normalizeAnswerText(question.correctAnswerText);
    const actual = normalizeAnswerText(answer.textResponse);
    if (!expected) {
      return { questionId: question.id, awardedPoints: null, isAutoGraded: false };
    }
    const acceptedList = expected.split('|').map((s) => s.trim()).filter(Boolean);
    const matched = acceptedList.includes(actual);
    return {
      questionId: question.id,
      awardedPoints: matched ? question.points : 0,
      isAutoGraded: true,
    };
  }

  return { questionId: question.id, awardedPoints: null, isAutoGraded: false };
}

export function computeSubmissionTotals(
  questions: GradeableQuestion[],
  results: AutoGradeResult[]
): {
  autoScore: number;
  maxScore: number;
  hasPendingManual: boolean;
} {
  const maxScore = questions.reduce((sum, q) => sum + Number(q.points || 0), 0);
  let autoScore = 0;
  let hasPendingManual = false;

  for (const q of questions) {
    const res = results.find((r) => r.questionId === q.id);
    if (!res || res.awardedPoints === null) {
      hasPendingManual = true;
    } else {
      autoScore += Number(res.awardedPoints);
    }
  }

  return {
    autoScore: Math.round(autoScore * 100) / 100,
    maxScore: Math.round(maxScore * 100) / 100,
    hasPendingManual,
  };
}

export function computeRemainingSeconds(params: {
  startedAtMs: number;
  durationMinutes: number;
  examEndTimeMs: number;
  nowMs: number;
}): number {
  const durationDeadline = params.startedAtMs + params.durationMinutes * 60 * 1000;
  const effectiveDeadline = Math.min(durationDeadline, params.examEndTimeMs);
  return Math.max(0, Math.floor((effectiveDeadline - params.nowMs) / 1000));
}

export function parseQuestionsFromWordPaste(rawText: string): ParsedWordQuestion[] {
  const blocks = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const parsed: ParsedWordQuestion[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let header = lines[0].replace(/^(?:Q\d+|Question\s*\d+|\d+)[\.\):\-]\s*/i, '').trim();
    let points = 2;
    const ptsMatch = header.match(/\((\d+(?:[.,]\d+)?)\s*(?:pts?|points?)\)\s*$/i);
    if (ptsMatch) {
      points = parseFloat(ptsMatch[1].replace(',', '.'));
      header = header.replace(ptsMatch[0], '').trim();
    }

    const optionLines = lines.slice(1).filter((l) => /^[A-Fa-f1-6][\.\)]\s+/.test(l));
    if (optionLines.length >= 2) {
      const optionsJson: ParsedOption[] = optionLines.map((line, idx) => {
        const cleanLine = line.replace(/^[A-Fa-f1-6][\.\)]\s+/, '').trim();
        const isCorrect = /\*$/.test(cleanLine) || /\[x\]/i.test(cleanLine) || /\(correct\)/i.test(cleanLine);
        const text = cleanLine
          .replace(/\*$/, '')
          .replace(/\[x\]/gi, '')
          .replace(/\(correct\)/gi, '')
          .trim();
        return {
          id: `opt_${idx + 1}`,
          text,
          isCorrect,
        };
      });

      const correctCount = optionsJson.filter((o) => o.isCorrect).length;
      const isTrueFalse =
        optionsJson.length === 2 &&
        optionsJson.some((o) => /^vrai$/i.test(o.text)) &&
        optionsJson.some((o) => /^faux$/i.test(o.text));

      parsed.push({
        prompt: header,
        type: isTrueFalse ? 'true_false' : correctCount > 1 ? 'qcm_multiple' : 'qcm_single',
        points,
        optionsJson,
        requiresManualGrading: false,
      });
    } else {
      const answerLine = lines.slice(1).find((l) => /^(?:réponse|reponse|rép)\s*:/i.test(l));
      if (answerLine) {
        const expected = answerLine.replace(/^(?:réponse|reponse|rép)\s*:/i, '').trim();
        parsed.push({
          prompt: header,
          type: 'short_answer',
          points,
          optionsJson: [],
          correctAnswerText: expected,
          requiresManualGrading: false,
        });
      } else {
        parsed.push({
          prompt: lines.join('\n').replace(/^(?:Q\d+|Question\s*\d+|\d+)[\.\):\-]\s*/i, '').replace(/\(\d+(?:[.,]\d+)?\s*(?:pts?|points?)\)/i, '').trim(),
          type: 'long_answer',
          points,
          optionsJson: [],
          requiresManualGrading: true,
        });
      }
    }
  }

  return parsed;
}
