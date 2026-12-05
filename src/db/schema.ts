import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface QuestionOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export const mediaAssets = pgTable('media_assets', {
  id: text('id').primaryKey(),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  uploadedByUid: text('uploaded_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const brandSettings = pgTable('brand_settings', {
  id: serial('id').primaryKey(),
  platformName: text('platform_name').notNull().default('OEM — Objectif Examens Mali'),
  tagline: text('tagline').notNull().default("L'évaluation scolaire numérique au service du Mali"),
  primaryColor: text('primary_color').notNull().default('#3B0F70'),
  secondaryColor: text('secondary_color').notNull().default('#5B21B6'),
  accentColor: text('accent_color').notNull().default('#D4AF37'),
  darkColor: text('dark_color').notNull().default('#130724'),
  logoMainAssetId: text('logo_main_asset_id'),
  logoDarkAssetId: text('logo_dark_asset_id'),
  logoLightAssetId: text('logo_light_asset_id'),
  faviconAssetId: text('favicon_asset_id'),
  allowStudentSelfRecovery: boolean('allow_student_self_recovery').notNull().default(true),
  autosaveIntervalSeconds: integer('autosave_interval_seconds').notNull().default(10),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const schools = pgTable('schools', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  region: text('region').notNull(),
  city: text('city').notNull(),
  type: text('type').notNull().default('Lycée'),
  isActive: boolean('is_active').notNull().default(true),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('teacher'), // 'admin' | 'teacher'
  schoolId: integer('school_id').references(() => schools.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').notNull().default(true),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  level: text('level').notNull(),
  schoolId: integer('school_id')
    .references(() => schools.id, { onDelete: 'cascade' })
    .notNull(),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  defaultCoefficient: integer('default_coefficient').notNull().default(2),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const exams = pgTable('exams', {
  id: serial('id').primaryKey(),
  shareCode: text('share_code').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  teacherId: integer('teacher_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  schoolId: integer('school_id')
    .references(() => schools.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  coefficient: integer('coefficient').notNull().default(2),
  durationMinutes: integer('duration_minutes').notNull().default(60),
  totalPoints: real('total_points').notNull().default(20),
  startTime: timestamp('start_time').notNull(),
  endTime: timestamp('end_time').notNull(),
  autoSubmitOnExpiry: boolean('auto_submit_on_expiry').notNull().default(true),
  status: text('status').notNull().default('published'), // 'draft' | 'published' | 'closed'
  resultsPublished: boolean('results_published').notNull().default(false),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const questions = pgTable('questions', {
  id: serial('id').primaryKey(),
  examId: integer('exam_id')
    .references(() => exams.id, { onDelete: 'cascade' })
    .notNull(),
  orderIndex: integer('order_index').notNull().default(0),
  type: text('type').notNull(), // qcm_single | qcm_multiple | true_false | short_answer | long_answer | essay | image_question | student_photo
  prompt: text('prompt').notNull(),
  imageAssetId: text('image_asset_id'),
  optionsJson: jsonb('options_json').$type<QuestionOption[]>().notNull().default([]),
  correctAnswerText: text('correct_answer_text'),
  points: real('points').notNull().default(2),
  requiresManualGrading: boolean('requires_manual_grading').notNull().default(false),
});

export const submissions = pgTable('submissions', {
  id: serial('id').primaryKey(),
  trackingCode: text('tracking_code').notNull().unique(),
  examId: integer('exam_id')
    .references(() => exams.id, { onDelete: 'cascade' })
    .notNull(),
  studentFirstName: text('student_first_name').notNull(),
  studentLastName: text('student_last_name').notNull(),
  schoolId: integer('school_id')
    .references(() => schools.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  identityFingerprint: text('identity_fingerprint').notNull(),
  deviceToken: text('device_token').notNull(),
  status: text('status').notNull().default('in_progress'), // 'in_progress' | 'submitted' | 'auto_graded' | 'graded'
  startedAt: timestamp('started_at').defaultNow().notNull(),
  submittedAt: timestamp('submitted_at'),
  lastSavedAt: timestamp('last_saved_at').defaultNow().notNull(),
  elapsedSeconds: integer('elapsed_seconds').notNull().default(0),
  totalScore: real('total_score'),
  maxScore: real('max_score').notNull().default(20),
  teacherComment: text('teacher_comment'),
  isDemo: boolean('is_demo').notNull().default(false),
});

export const answers = pgTable('answers', {
  id: serial('id').primaryKey(),
  submissionId: integer('submission_id')
    .references(() => submissions.id, { onDelete: 'cascade' })
    .notNull(),
  questionId: integer('question_id')
    .references(() => questions.id, { onDelete: 'cascade' })
    .notNull(),
  selectedOptionsJson: jsonb('selected_options_json').$type<string[]>().notNull().default([]),
  textResponse: text('text_response'),
  photoAssetId: text('photo_asset_id'),
  awardedPoints: real('awarded_points'),
  isAutoGraded: boolean('is_auto_graded').notNull().default(false),
  feedback: text('feedback'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  actorUid: text('actor_uid').notNull(),
  actorName: text('actor_name').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetLabel: text('target_label').notNull(),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  channel: text('channel').notNull().default('platform'),
  audience: text('audience').notNull().default('all'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contactRequests = pgTable('contact_requests', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  organization: text('organization').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  requestType: text('request_type').notNull().default('demonstration'),
  message: text('message').notNull(),
  status: text('status').notNull().default('nouveau'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const futureModuleConfigs = pgTable('future_module_configs', {
  id: serial('id').primaryKey(),
  moduleKey: text('module_key').notNull().unique(),
  label: text('label').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  status: text('status').notNull().default('ready_architecture'),
  enabledInPreview: boolean('enabled_in_preview').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const schoolsRelations = relations(schools, ({ many }) => ({
  classes: many(classes),
  users: many(users),
  exams: many(exams),
}));

export const examsRelations = relations(exams, ({ one, many }) => ({
  teacher: one(users, { fields: [exams.teacherId], references: [users.id] }),
  school: one(schools, { fields: [exams.schoolId], references: [schools.id] }),
  schoolClass: one(classes, { fields: [exams.classId], references: [classes.id] }),
  subject: one(subjects, { fields: [exams.subjectId], references: [subjects.id] }),
  questions: many(questions),
  submissions: many(submissions),
}));

export const questionsRelations = relations(questions, ({ one }) => ({
  exam: one(exams, { fields: [questions.examId], references: [exams.id] }),
}));

export const submissionsRelations = relations(submissions, ({ one, many }) => ({
  exam: one(exams, { fields: [submissions.examId], references: [exams.id] }),
  school: one(schools, { fields: [submissions.schoolId], references: [schools.id] }),
  schoolClass: one(classes, { fields: [submissions.classId], references: [classes.id] }),
  answers: many(answers),
}));

export const answersRelations = relations(answers, ({ one }) => ({
  submission: one(submissions, { fields: [answers.submissionId], references: [submissions.id] }),
  question: one(questions, { fields: [answers.questionId], references: [questions.id] }),
}));
