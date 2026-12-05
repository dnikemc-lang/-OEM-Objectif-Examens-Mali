import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  brandSettings,
  classes,
  exams,
  futureModuleConfigs,
  schools,
  subjects,
  submissions,
  users,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  // Remove any previously seeded demo records so only real operational data remains
  await db.delete(submissions).where(eq(submissions.isDemo, true));
  await db.delete(exams).where(eq(exams.isDemo, true));
  await db.delete(activityLogs).where(eq(activityLogs.isDemo, true));
  await db.delete(users).where(eq(users.isDemo, true));

  // Ensure Malian reference schools, classes, and subjects are treated as real reference records
  await db.update(schools).set({ isDemo: false }).where(eq(schools.isDemo, true));
  await db.update(classes).set({ isDemo: false }).where(eq(classes.isDemo, true));
  await db.update(subjects).set({ isDemo: false }).where(eq(subjects.isDemo, true));

  const existingBrand = await db.select().from(brandSettings);
  if (existingBrand.length === 0) {
    await db.insert(brandSettings).values({
      platformName: 'OEM — Objectif Examens Mali',
      tagline: "L'évaluation scolaire numérique au service du Mali",
      primaryColor: '#3B0F70',
      secondaryColor: '#5B21B6',
      accentColor: '#D4AF37',
      darkColor: '#130724',
      allowStudentSelfRecovery: true,
      autosaveIntervalSeconds: 10,
    });
  }

  const existingModules = await db.select().from(futureModuleConfigs);
  if (existingModules.length === 0) {
    await db.insert(futureModuleConfigs).values([
      {
        moduleKey: 'parent_portal',
        label: 'Espace Parent',
        category: 'Famille & Suivi',
        description: 'Portail dédié aux parents pour consulter les notes, absences et bulletins en temps réel.',
        status: 'ready_architecture',
        enabledInPreview: true,
      },
      {
        moduleKey: 'report_cards',
        label: 'Bulletins scolaires numériques',
        category: 'Académique',
        description: 'Génération automatisée des bulletins avec coefficients officiels du Mali et signature PDF.',
        status: 'ready_architecture',
        enabledInPreview: false,
      },
      {
        moduleKey: 'multi_school_network',
        label: 'Gestion multi-établissements',
        category: 'Administration',
        description: 'Pilotage centralisé pour académies d’enseignement et réseaux d’écoles privées.',
        status: 'ready_architecture',
        enabledInPreview: true,
      },
    ]);
  }

  const existingSchools = await db.select().from(schools);
  if (existingSchools.length > 0) {
    return;
  }

  const insertedSchools = await db
    .insert(schools)
    .values([
      {
        name: 'Lycée Askia Mohamed',
        code: 'LAM-BKO',
        region: 'District de Bamako',
        city: 'Bamako',
        type: 'Lycée',
        isActive: true,
        isDemo: false,
      },
      {
        name: 'Lycée Technique de Bamako',
        code: 'LTB-BKO',
        region: 'District de Bamako',
        city: 'Bamako',
        type: 'Lycée',
        isActive: true,
        isDemo: false,
      },
      {
        name: 'Lycée Mamadou Sarr',
        code: 'LMS-SEG',
        region: 'Ségou',
        city: 'Ségou',
        type: 'Lycée',
        isActive: true,
        isDemo: false,
      },
      {
        name: 'Groupe Scolaire Badalabougou',
        code: 'GSB-BKO',
        region: 'District de Bamako',
        city: 'Bamako',
        type: 'École Fondamentale',
        isActive: true,
        isDemo: false,
      },
    ])
    .returning();

  const [lam, ltb, lms, gsb] = insertedSchools;

  await db.insert(classes).values([
    { name: 'TSE - Terminale Sciences Exactes', level: 'Terminale', schoolId: lam.id, isDemo: false },
    { name: 'TLL - Terminale Lettres & Langues', level: 'Terminale', schoolId: lam.id, isDemo: false },
    { name: '11ème Sciences', level: '11ème Année', schoolId: ltb.id, isDemo: false },
    { name: 'TSE - Terminale Sciences Exactes', level: 'Terminale', schoolId: lms.id, isDemo: false },
    { name: '9ème Année A (DEF)', level: '9ème Année', schoolId: gsb.id, isDemo: false },
  ]);

  await db.insert(subjects).values([
    { name: 'Mathématiques', code: 'MATH', defaultCoefficient: 4, isDemo: false },
    { name: 'Physique-Chimie', code: 'PC', defaultCoefficient: 3, isDemo: false },
    { name: 'Français', code: 'FR', defaultCoefficient: 3, isDemo: false },
    { name: 'Sciences de la Vie et de la Terre', code: 'SVT', defaultCoefficient: 2, isDemo: false },
    { name: 'Histoire-Géographie', code: 'HG', defaultCoefficient: 2, isDemo: false },
  ]);
}
