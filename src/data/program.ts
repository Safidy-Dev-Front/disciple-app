import type { Category, CategoryId, Program, Project, ProjectStatus } from '../types';

export const DAILY_GOAL_MIN = 180;
export const WEEK_GOAL_H = 15;
export const SPRINT_WEEK_GOAL_H = 18;
export const THEORY_TARGET = 0.3;

export const CATEGORIES: Category[] = [
  { id: 'study', label: 'Étude technique', kind: 'THEORY', hint: 'Three.js, GLSL, WebGPU/TSL, GSAP, docs' },
  {
    id: 'reproduction',
    label: "Reproduction d'effets",
    kind: 'PRACTICE',
    hint: 'Awwwards, Codrops, shaders/animations',
  },
  { id: 'design', label: 'Design, DA & 3D', kind: 'PRACTICE', hint: 'Figma, Blender, direction artistique' },
  { id: 'experiment', label: 'Expérimentation personnelle', kind: 'PRACTICE', hint: 'Code créatif libre, prototypes' },
  {
    id: 'publish',
    label: 'Optimisation, publication & doc',
    kind: 'PRACTICE',
    hint: 'Perf, responsive, case studies, WIP',
  },
];

export const CATEGORY_BY_ID: Record<CategoryId, Category> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, Category>;

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  upcoming: 'À venir',
  in_progress: 'En cours',
  done: 'Terminé',
};

const project = (id: string, name: string, stack: string[]): Project => ({
  id,
  name,
  stack,
  status: 'upcoming',
  progress: 0,
});

/** Programme livré par défaut (modifiable ensuite dans l'onglet Roadmap). */
export const DEFAULT_PROGRAM: Program = {
  title: 'Roadmap 2027',
  quarters: [
    { id: 'q1', label: 'Q1', title: 'Advanced Motion & Creative UI', start: '2027-01-01', end: '2027-03-31' },
    { id: 'q2', label: 'Q2', title: 'Advanced Three.js & Shaders', start: '2027-04-01', end: '2027-06-30' },
    { id: 'q3', label: 'Q3', title: 'Interactive Experiences', start: '2027-07-01', end: '2027-09-30' },
    { id: 'q4', label: 'Q4', title: 'Production & Positioning', start: '2027-10-01', end: '2027-12-31' },
  ],
  projects: [
    project('liquid-memories', 'Liquid Memories', ['GLSL', 'WebGL', 'GSAP']),
    project('type-in-motion', 'Type in Motion', ['Three.js', 'GSAP', 'Typography']),
    project('digital-organism', 'Digital Organism', ['WebGPU', 'Physics', 'Particles']),
    project('beyond-space', 'Beyond Space', ['Three.js', 'Blender', 'ScrollTrigger']),
    project('person-in-mirror', 'The Person in the Mirror', ['Shaders', 'Reflection', 'Interaction']),
  ],
};

export const createDefaultProgram = (): Program => structuredClone(DEFAULT_PROGRAM);

export interface GuidedBlock {
  key: string;
  title: string;
  subtitle: string;
  minutes: number;
  kind: 'work' | 'break' | 'close';
}

/** Session guidée de 3 h : 75 / 15 / 75 / 15. */
export const GUIDED_BLOCKS: GuidedBlock[] = [
  { key: 'dw1', title: 'Deep Work #1', subtitle: 'Concentration totale', minutes: 75, kind: 'work' },
  { key: 'break', title: 'Déconnexion écran', subtitle: 'Lève-toi, regarde loin', minutes: 15, kind: 'break' },
  { key: 'dw2', title: 'Deep Work #2', subtitle: 'Deuxième bloc profond', minutes: 75, kind: 'work' },
  {
    key: 'close',
    title: 'Clôture',
    subtitle: 'Commit Git, capture & prochaine micro-tâche',
    minutes: 15,
    kind: 'close',
  },
];

export const MANUAL_SESSION_LABEL = 'Session hors-ligne / rattrapage';
