/** Nature pédagogique d'une catégorie : sert au ratio 30 % théorie / 70 % pratique. */
export type CategoryKind = 'THEORY' | 'PRACTICE';

export type CategoryId = 'study' | 'reproduction' | 'design' | 'experiment' | 'publish';

export interface Category {
  id: CategoryId;
  label: string;
  kind: CategoryKind;
  hint: string;
}

/** Identifiant libre : les projets sont créés / supprimés par l'utilisateur. */
export type ProjectId = string;

export type ProjectStatus = 'upcoming' | 'in_progress' | 'done';

/** Partie « avancement » d'un projet. */
export interface ProjectState {
  status: ProjectStatus;
  /** Avancement 0–100. */
  progress: number;
}

export interface Project extends ProjectState {
  id: ProjectId;
  name: string;
  stack: string[];
}

export interface Quarter {
  id: string;
  /** Code court affiché (Q1, S1, Phase 1…). */
  label: string;
  title: string;
  /** Bornes incluses, format YYYY-MM-DD. */
  start: string;
  end: string;
}

/** Programme éditable : titre, périodes (triées par date) et projets (ordre d'affichage). */
export interface Program {
  title: string;
  quarters: Quarter[];
  projects: Project[];
}

/** `live` = chronométré en direct, `manual` = ajouté à la main (rattrapage, hors-ligne…). */
export type SessionSource = 'live' | 'manual';

export interface Session {
  id: string;
  /** Jour de rattachement (local), YYYY-MM-DD. */
  date: string;
  /** Heure de début locale, HH:MM. */
  startTime: string;
  durationSec: number;
  categoryId: CategoryId;
  projectId: ProjectId | null;
  source: SessionSource;
  /** Vrai si une session chronométrée a vu sa durée corrigée à la main. */
  adjusted: boolean;
  label: string;
  note: string;
  createdAt: number;
}

export type TimerStatus = 'idle' | 'running' | 'paused';

/**
 * Chronomètre basé sur des timestamps : le temps écoulé vaut
 * `accumulatedMs + (now - startedAt)` quand il tourne. Il reste donc exact
 * même si l'onglet dort en arrière-plan ou si la page est rechargée.
 */
export interface TimerState {
  status: TimerStatus;
  /** Début du segment en cours (ms epoch), null si en pause / arrêté. */
  startedAt: number | null;
  accumulatedMs: number;
  /** Premier démarrage de la session (ms epoch), pour dater la session. */
  sessionStartedAt: number | null;
  guided: boolean;
  /** Nombre de blocs guidés déjà signalés (0–4). */
  blocksNotified: number;
  categoryId: CategoryId;
  projectId: ProjectId | null;
  /** Minuteur du mode libre : durée cible en minutes (null = pas de minuteur). */
  targetMin: number | null;
  targetNotified: boolean;
  /** Début de la pause en cours (ms epoch), pour le rappel « toujours en pause ». */
  pausedAt: number | null;
  pauseReminded: boolean;
}

export interface Settings {
  /** Semaine sprint : 6 jours / 18 h au lieu de 5 jours / 15 h. */
  sprintWeek: boolean;
  sound: boolean;
  /** Notifications système (permission navigateur accordée et activées par l'utilisateur). */
  notifications: boolean;
  /** Heure du rappel quotidien si les 3 h ne sont pas validées (null = désactivé). */
  dailyReminderHour: number | null;
  /** Rappel après N minutes de pause (null = désactivé). */
  pauseReminderMin: number | null;
  /** Ouvre le mini-minuteur flottant au démarrage du chrono. */
  autoMiniTimer: boolean;
}

/** Évite d'envoyer deux fois la même notification dans la journée. */
export interface NotifiedState {
  goalFor: string | null;
  dailyReminderFor: string | null;
}

export interface AppData {
  version: 2;
  sessions: Session[];
  program: Program;
  timer: TimerState;
  settings: Settings;
  notified: NotifiedState;
}

export type DayStatus = 'none' | 'in_progress' | 'validated' | 'sprint' | 'missed';
