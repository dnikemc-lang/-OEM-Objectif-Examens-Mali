export interface BrandSettings {
  id: number;
  platformName: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  darkColor: string;
  logoMainAssetId: string | null;
  logoDarkAssetId: string | null;
  logoLightAssetId: string | null;
  faviconAssetId: string | null;
  allowStudentSelfRecovery: boolean;
  autosaveIntervalSeconds: number;
}

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'admin' | 'teacher';
  schoolId: number | null;
  isDemo: boolean;
  isActive?: boolean;
}

export interface School {
  id: number;
  name: string;
  code: string;
  region: string;
  city: string;
  type: string;
  isActive: boolean;
  isDemo: boolean;
}

export interface SchoolClass {
  id: number;
  name: string;
  level: string;
  schoolId: number;
  isDemo: boolean;
}

export interface Subject {
  id: number;
  name: string;
  code: string;
  defaultCoefficient: number;
  isDemo: boolean;
}

export interface ExamOption {
  id: string;
  text: string;
  isCorrect?: boolean;
}

export interface ExamQuestion {
  id: number;
  orderIndex: number;
  type:
    | 'qcm_single'
    | 'qcm_multiple'
    | 'true_false'
    | 'short_answer'
    | 'long_answer'
    | 'essay'
    | 'image_question'
    | 'student_photo';
  prompt: string;
  imageAssetId?: string | null;
  optionsJson: ExamOption[];
  correctAnswerText?: string | null;
  points: number;
  requiresManualGrading?: boolean;
}

export interface ExamSummary {
  id: number;
  shareCode: string;
  title: string;
  description: string;
  teacherId?: number;
  schoolId: number;
  classId: number;
  subjectId: number;
  schoolName?: string;
  className?: string;
  subjectName?: string;
  coefficient: number;
  durationMinutes: number;
  totalPoints: number;
  startTime: string;
  endTime: string;
  autoSubmitOnExpiry?: boolean;
  status?: string;
  resultsPublished: boolean;
  isDemo: boolean;
  questionCount?: number;
  submissionCount?: number;
  pendingManualCount?: number;
  finishedCount?: number;
  averageScore?: number | null;
}

export interface SubmissionAnswer {
  id?: number;
  questionId: number;
  selectedOptionsJson: string[];
  textResponse?: string | null;
  photoAssetId?: string | null;
  awardedPoints?: number | null;
  isAutoGraded?: boolean;
  feedback?: string | null;
}

export interface SubmissionRecord {
  id: number;
  trackingCode: string;
  examId: number;
  studentFirstName: string;
  studentLastName: string;
  schoolId: number;
  classId: number;
  schoolName?: string;
  className?: string;
  deviceToken: string;
  status: string;
  startedAt: string;
  submittedAt: string | null;
  lastSavedAt: string;
  elapsedSeconds: number;
  totalScore: number | null;
  maxScore: number;
  teacherComment: string | null;
  answers?: SubmissionAnswer[];
}

export interface FutureModuleConfig {
  id: number;
  moduleKey: string;
  label: string;
  category: string;
  description: string;
  status: string;
  enabledInPreview: boolean;
}
