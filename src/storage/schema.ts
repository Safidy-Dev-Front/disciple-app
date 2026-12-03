import { CATEGORY_BY_ID, createDefaultProgram } from '../data/program';
import { isValidDayKey, isValidTime } from '../lib/time';
import type {
  AppData,
  CategoryId,
  NotifiedState,
  Program,
  Project,
  ProjectStatus,
  Quarter,
  Session,
  Settings,
  TimerState,
} from '../types';

export const SCHEMA_VERSION = 2 as const;

export const DEFAULT_TIMER: TimerState = {
  status: 'idle',
  startedAt: null,
  accumulatedMs: 0,
  sessionStartedAt: null,
  guided: false,
  blocksNotified: 0,
  categoryId: 'study',
  projectId: null,
  targetMin: null,
  targetNotified: false,
  pausedAt: null,
  pauseReminded: false,
};

export const DEFAULT_SETTINGS: Settings = {
  sprintWeek: false,
  sound: true,
  notifications: false,
  dailyReminderHour: 19,
  pauseReminderMin: 15,
  autoMiniTimer: true,
};

export const DEFAULT_NOTIFIED: NotifiedState = { goalFor: null, dailyReminderFor: null };

export function createEmptyData(): AppData {
  return {
    version: SCHEMA_VERSION,
    sessions: [],
    program: createDefaultProgram(),
    timer: { ...DEFAULT_TIMER },
    settings: { ...DEFAULT_SETTINGS },
    notified: { ...DEFAULT_NOTIFIED },
  };
}

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);

export const isCategoryId = (v: unknown): v is CategoryId => typeof v === 'string' && v in CATEGORY_BY_ID;
const isProjectStatus = (v: unknown): v is ProjectStatus => v === 'upcoming' || v === 'in_progress' || v === 'done';

/** Ids de projets existants : une référence vers un projet supprimé devient `null`. */
type ProjectIds = ReadonlySet<string>;
const projectRef = (v: unknown, ids: ProjectIds): string | null => (typeof v === 'string' && ids.has(v) ? v : null);

function sanitizeSession(v: unknown, ids: ProjectIds): Session | null {
  if (!isObj(v)) return null;
  if (typeof v.id !== 'string' || !isValidDayKey(v.date) || !isCategoryId(v.categoryId)) return null;
  if (!isFiniteNum(v.durationSec) || v.durationSec <= 0) return null;
  return {
    id: v.id,
    date: v.date,
    startTime: isValidTime(v.startTime) ? v.startTime : '09:00',
    durationSec: Math.round(v.durationSec),
    categoryId: v.categoryId,
    projectId: projectRef(v.projectId, ids),
    source: v.source === 'manual' ? 'manual' : 'live',
    adjusted: v.adjusted === true,
    label: str(v.label),
    note: str(v.note),
    createdAt: isFiniteNum(v.createdAt) ? v.createdAt : Date.now(),
  };
}

const clampProgress = (v: unknown): number => (isFiniteNum(v) ? Math.min(100, Math.max(0, Math.round(v))) : 0);

function sanitizeProject(v: unknown): Project | null {
  if (!isObj(v) || typeof v.id !== 'string' || !v.id) return null;
  return {
    id: v.id,
    name: str(v.name).trim() || 'Projet sans nom',
    stack: Array.isArray(v.stack)
      ? v.stack.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim())
      : [],
    status: isProjectStatus(v.status) ? v.status : 'upcoming',
    progress: clampProgress(v.progress),
  };
}

function sanitizeQuarter(v: unknown): Quarter | null {
  if (!isObj(v) || typeof v.id !== 'string' || !v.id) return null;
  if (!isValidDayKey(v.start) || !isValidDayKey(v.end) || v.start > v.end) return null;
  return { id: v.id, label: str(v.label).trim(), title: str(v.title).trim(), start: v.start, end: v.end };
}

function uniqueById<T extends { id: string }>(items: (T | null)[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const x of items) {
    if (x === null || seen.has(x.id)) continue;
    seen.add(x.id);
    out.push(x);
  }
  return out;
}

export const sortQuarters = (quarters: Quarter[]): Quarter[] =>
  [...quarters].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));

/**
 * v2 : `raw.program` complet. v1 (ancien format) : programme par défaut,
 * avec le statut / avancement stockés dans `raw.projects` (Record par id).
 */
function sanitizeProgram(raw: Obj): Program {
  const def = createDefaultProgram();
  const p = raw.program;
  if (isObj(p)) {
    return {
      title: str(p.title).trim() || def.title,
      quarters: Array.isArray(p.quarters) ? sortQuarters(uniqueById(p.quarters.map(sanitizeQuarter))) : def.quarters,
      projects: Array.isArray(p.projects) ? uniqueById(p.projects.map(sanitizeProject)) : def.projects,
    };
  }
  const legacy = isObj(raw.projects) ? raw.projects : {};
  def.projects = def.projects.map((proj) => {
    const st = legacy[proj.id];
    if (!isObj(st)) return proj;
    return {
      ...proj,
      status: isProjectStatus(st.status) ? st.status : 'upcoming',
      progress: clampProgress(st.progress),
    };
  });
  return def;
}

function sanitizeTimer(v: unknown, ids: ProjectIds): TimerState {
  if (!isObj(v)) return { ...DEFAULT_TIMER };
  const status = v.status === 'running' || v.status === 'paused' ? v.status : 'idle';
  const startedAt = isFiniteNum(v.startedAt) ? v.startedAt : null;
  const timer: TimerState = {
    status,
    startedAt: status === 'running' ? startedAt : null,
    accumulatedMs: isFiniteNum(v.accumulatedMs) ? Math.max(0, v.accumulatedMs) : 0,
    sessionStartedAt: isFiniteNum(v.sessionStartedAt) ? v.sessionStartedAt : null,
    guided: v.guided === true,
    blocksNotified: isFiniteNum(v.blocksNotified) ? Math.min(4, Math.max(0, Math.floor(v.blocksNotified))) : 0,
    categoryId: isCategoryId(v.categoryId) ? v.categoryId : 'study',
    projectId: projectRef(v.projectId, ids),
    targetMin: isFiniteNum(v.targetMin) && v.targetMin > 0 ? Math.round(v.targetMin) : null,
    targetNotified: v.targetNotified === true,
    pausedAt: status === 'paused' && isFiniteNum(v.pausedAt) ? v.pausedAt : null,
    pauseReminded: v.pauseReminded === true,
  };
  // Un chrono « running » sans timestamp de départ est incohérent : on le met en pause.
  if (timer.status === 'running' && timer.startedAt === null) timer.status = 'paused';
  return timer;
}

function sanitizeSettings(v: unknown): Settings {
  if (!isObj(v)) return { ...DEFAULT_SETTINGS };
  return {
    sprintWeek: v.sprintWeek === true,
    sound: v.sound !== false,
    notifications: v.notifications === true,
    dailyReminderHour: optionalInt(v.dailyReminderHour, DEFAULT_SETTINGS.dailyReminderHour, 0, 23),
    pauseReminderMin: optionalInt(v.pauseReminderMin, DEFAULT_SETTINGS.pauseReminderMin, 1, 240),
    autoMiniTimer: v.autoMiniTimer !== false,
  };
}

/** `null` explicite = désactivé ; absent ou invalide = valeur par défaut. */
function optionalInt(v: unknown, fallback: number | null, min: number, max: number): number | null {
  if (v === null) return null;
  return isFiniteNum(v) && v >= min && v <= max ? Math.round(v) : fallback;
}

function sanitizeNotified(v: unknown): NotifiedState {
  if (!isObj(v)) return { ...DEFAULT_NOTIFIED };
  return {
    goalFor: isValidDayKey(v.goalFor) ? v.goalFor : null,
    dailyReminderFor: isValidDayKey(v.dailyReminderFor) ? v.dailyReminderFor : null,
  };
}

/**
 * Valide et normalise des données inconnues (localStorage, import…).
 * Ne jette jamais : toute donnée corrompue est remplacée par une valeur par défaut.
 */
export function parseAppData(raw: unknown): AppData {
  if (!isObj(raw)) return createEmptyData();
  // Migration v1 → v2 gérée par sanitizeProgram (programme figé → programme éditable).
  const program = sanitizeProgram(raw);
  const ids: ProjectIds = new Set(program.projects.map((p) => p.id));
  const sessions = Array.isArray(raw.sessions)
    ? raw.sessions.map((x) => sanitizeSession(x, ids)).filter((s): s is Session => s !== null)
    : [];
  return {
    version: SCHEMA_VERSION,
    sessions,
    program,
    timer: sanitizeTimer(raw.timer, ids),
    settings: sanitizeSettings(raw.settings),
    notified: sanitizeNotified(raw.notified),
  };
}
