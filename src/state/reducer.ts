import { dayKey, timeOfDay } from '../lib/time';
import { elapsedMs } from '../lib/timer';
import { DEFAULT_TIMER, sortQuarters } from '../storage/schema';
import type {
  AppData,
  NotifiedState,
  Program,
  Project,
  ProjectId,
  Quarter,
  Session,
  Settings,
  TimerState,
} from '../types';

export type Action =
  | { type: 'timer/start'; now: number }
  | { type: 'timer/pause'; now: number }
  | { type: 'timer/resume'; now: number }
  | { type: 'timer/discard' }
  | {
      type: 'timer/configure';
      patch: Partial<
        Pick<
          TimerState,
          'guided' | 'categoryId' | 'projectId' | 'blocksNotified' | 'targetMin' | 'targetNotified' | 'pauseReminded'
        >
      >;
    }
  | { type: 'notified/mark'; patch: Partial<NotifiedState> }
  | { type: 'timer/save'; now: number; id: string; note: string }
  | { type: 'session/add'; session: Session }
  | { type: 'session/update'; session: Session }
  | { type: 'session/delete'; id: string }
  | { type: 'project/add'; project: Project }
  | { type: 'project/update'; id: ProjectId; patch: Partial<Omit<Project, 'id'>> }
  | { type: 'project/delete'; id: ProjectId }
  | { type: 'project/move'; id: ProjectId; delta: -1 | 1 }
  | { type: 'quarter/upsert'; quarter: Quarter }
  | { type: 'quarter/delete'; id: string }
  | { type: 'program/rename'; title: string }
  | { type: 'settings/update'; patch: Partial<Settings> }
  | { type: 'data/replace'; data: AppData };

/** Une session sur un projet « À venir » le fait passer « En cours ». */
function touchProject(program: Program, id: ProjectId | null): Program {
  if (!id || !program.projects.some((p) => p.id === id && p.status === 'upcoming')) return program;
  return { ...program, projects: program.projects.map((p) => (p.id === id ? { ...p, status: 'in_progress' } : p)) };
}

const withProjects = (state: AppData, projects: Project[]): AppData => ({
  ...state,
  program: { ...state.program, projects },
});

const sortSessions = (sessions: Session[]): Session[] =>
  [...sessions].sort((a, b) =>
    a.date === b.date ? b.startTime.localeCompare(a.startTime) : b.date.localeCompare(a.date),
  );

/** Remet le chrono à zéro en conservant les préférences (mode, catégorie, projet, minuteur). */
const resetTimer = (t: TimerState): TimerState => ({
  ...DEFAULT_TIMER,
  guided: t.guided,
  categoryId: t.categoryId,
  projectId: t.projectId,
  targetMin: t.targetMin,
});

/** Durée minimale enregistrable depuis le chrono. */
export const MIN_SESSION_SEC = 60;

export function reducer(state: AppData, action: Action): AppData {
  const { timer } = state;
  switch (action.type) {
    case 'timer/start':
      if (timer.status !== 'idle') return state;
      return {
        ...state,
        timer: {
          ...timer,
          status: 'running',
          startedAt: action.now,
          accumulatedMs: 0,
          sessionStartedAt: action.now,
          blocksNotified: 0,
          targetNotified: false,
          pausedAt: null,
          pauseReminded: false,
        },
      };

    case 'timer/pause':
      if (timer.status !== 'running') return state;
      return {
        ...state,
        timer: {
          ...timer,
          status: 'paused',
          accumulatedMs: elapsedMs(timer, action.now),
          startedAt: null,
          pausedAt: action.now,
          pauseReminded: false,
        },
      };

    case 'timer/resume':
      if (timer.status !== 'paused') return state;
      return { ...state, timer: { ...timer, status: 'running', startedAt: action.now, pausedAt: null } };

    case 'timer/discard':
      return {
        ...state,
        timer: resetTimer(timer),
      };

    case 'timer/configure':
      return { ...state, timer: { ...timer, ...action.patch } };

    case 'timer/save': {
      if (timer.status === 'idle') return state;
      const durationSec = Math.round(elapsedMs(timer, action.now) / 1000);
      if (durationSec < MIN_SESSION_SEC) return state;
      const started = new Date(timer.sessionStartedAt ?? action.now - durationSec * 1000);
      const session: Session = {
        id: action.id,
        date: dayKey(started),
        startTime: timeOfDay(started),
        durationSec,
        categoryId: timer.categoryId,
        projectId: timer.projectId,
        source: 'live',
        adjusted: false,
        label: timer.guided ? 'Session guidée 3h' : '',
        note: action.note.trim(),
        createdAt: action.now,
      };
      return {
        ...state,
        sessions: sortSessions([session, ...state.sessions]),
        program: touchProject(state.program, session.projectId),
        timer: resetTimer(timer),
      };
    }

    case 'session/add':
      return {
        ...state,
        sessions: sortSessions([action.session, ...state.sessions]),
        program: touchProject(state.program, action.session.projectId),
      };

    case 'session/update':
      return {
        ...state,
        sessions: sortSessions(state.sessions.map((s) => (s.id === action.session.id ? action.session : s))),
        program: touchProject(state.program, action.session.projectId),
      };

    case 'session/delete':
      return { ...state, sessions: state.sessions.filter((s) => s.id !== action.id) };

    case 'project/add':
      if (state.program.projects.some((p) => p.id === action.project.id)) return state;
      return withProjects(state, [...state.program.projects, action.project]);

    case 'project/update':
      return withProjects(
        state,
        state.program.projects.map((p) => {
          if (p.id !== action.id) return p;
          const next = { ...p, ...action.patch };
          next.progress = Math.min(100, Math.max(0, Math.round(next.progress)));
          return next;
        }),
      );

    case 'project/delete':
      // Les sessions sont conservées, simplement détachées du projet supprimé.
      return {
        ...withProjects(
          state,
          state.program.projects.filter((p) => p.id !== action.id),
        ),
        sessions: state.sessions.map((s) => (s.projectId === action.id ? { ...s, projectId: null } : s)),
        timer: timer.projectId === action.id ? { ...timer, projectId: null } : timer,
      };

    case 'project/move': {
      const list = [...state.program.projects];
      const i = list.findIndex((p) => p.id === action.id);
      const j = i + action.delta;
      if (i < 0 || j < 0 || j >= list.length) return state;
      [list[i], list[j]] = [list[j], list[i]];
      return withProjects(state, list);
    }

    case 'quarter/upsert': {
      const exists = state.program.quarters.some((q) => q.id === action.quarter.id);
      const quarters = exists
        ? state.program.quarters.map((q) => (q.id === action.quarter.id ? action.quarter : q))
        : [...state.program.quarters, action.quarter];
      return { ...state, program: { ...state.program, quarters: sortQuarters(quarters) } };
    }

    case 'quarter/delete':
      return {
        ...state,
        program: { ...state.program, quarters: state.program.quarters.filter((q) => q.id !== action.id) },
      };

    case 'program/rename':
      return { ...state, program: { ...state.program, title: action.title } };

    case 'notified/mark':
      return { ...state, notified: { ...state.notified, ...action.patch } };

    case 'settings/update':
      return { ...state, settings: { ...state.settings, ...action.patch } };

    case 'data/replace':
      return { ...action.data, sessions: sortSessions(action.data.sessions) };

    default:
      return state;
  }
}
