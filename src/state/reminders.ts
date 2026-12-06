import { GUIDED_BLOCKS } from '../data/program';
import { DAILY_GOAL_SEC, isWorkday } from '../lib/stats';
import { dayKey, formatDuration, formatHMS, todayKey } from '../lib/time';
import { elapsedMs, guidedPosition } from '../lib/timer';
import type { AppData, NotifiedState, TimerState } from '../types';

export type ReminderKind = 'block' | 'target' | 'goal' | 'pause' | 'daily';

export interface ReminderEvent {
  kind: ReminderKind;
  title: string;
  body: string;
  /** Même tag = remplace la notification système précédente. */
  tag: string;
  sticky: boolean;
}

export interface ReminderCheck {
  events: ReminderEvent[];
  timerPatch: Partial<TimerState>;
  notifiedPatch: Partial<NotifiedState>;
}

/** Temps du jour : sessions enregistrées + chrono en cours (s'il a démarré aujourd'hui). */
export function todayTotalMs(data: AppData, now: number): number {
  const today = todayKey(now);
  const savedSec = data.sessions.reduce((acc, s) => (s.date === today ? acc + s.durationSec : acc), 0);
  const { timer } = data;
  const counts =
    timer.status !== 'idle' && timer.sessionStartedAt !== null && dayKey(new Date(timer.sessionStartedAt)) === today;
  return savedSec * 1000 + (counts ? elapsedMs(timer, now) : 0);
}

/**
 * Moteur de rappels, pur et testable : à partir de l'état et de l'heure, renvoie
 * les notifications à émettre et les drapeaux à mémoriser pour ne pas les répéter.
 * Chaque rappel n'est émis qu'une fois, même si l'app a dormi longtemps.
 */
export function checkReminders(data: AppData, now: number): ReminderCheck {
  const { timer, settings, notified } = data;
  const events: ReminderEvent[] = [];
  const timerPatch: Partial<TimerState> = {};
  const notifiedPatch: Partial<NotifiedState> = {};
  const today = todayKey(now);
  const elapsed = elapsedMs(timer, now);
  const running = timer.status === 'running';
  const totalMs = todayTotalMs(data, now);
  const goalMs = DAILY_GOAL_SEC * 1000;

  // 1. Fin d'un bloc de la session guidée 75 / 15 / 75 / 15.
  if (running && timer.guided) {
    const { completed } = guidedPosition(elapsed);
    if (completed > timer.blocksNotified) {
      const ended = GUIDED_BLOCKS[completed - 1];
      const next = GUIDED_BLOCKS[completed];
      events.push({
        kind: 'block',
        title: next ? `${ended.title} terminé` : 'Session guidée terminée',
        body: next
          ? `Place à : ${next.title} (${next.minutes} min). ${next.subtitle}.`
          : 'Les 4 blocs sont faits. Enregistre ta session et note la prochaine micro-tâche.',
        tag: 'block',
        sticky: true,
      });
      timerPatch.blocksNotified = completed;
    }
  }

  // 2. Minuteur du mode libre écoulé.
  if (running && !timer.guided && timer.targetMin !== null && !timer.targetNotified) {
    if (elapsed >= timer.targetMin * 60_000) {
      events.push({
        kind: 'target',
        title: 'Minuteur écoulé',
        body: `${formatDuration(timer.targetMin * 60)} de travail. Le chrono continue : pause ou enregistre ta session.`,
        tag: 'target',
        sticky: true,
      });
      timerPatch.targetNotified = true;
    }
  }

  // 3. Objectif des 3 h atteint pendant que le chrono tourne.
  if (running && totalMs >= goalMs && notified.goalFor !== today) {
    events.push({
      kind: 'goal',
      title: '3h validées ✓',
      body: "L'objectif du jour est atteint. Tout ce qui suit compte en Sprint (+).",
      tag: 'goal',
      sticky: false,
    });
    notifiedPatch.goalFor = today;
  }

  // 4. Pause qui s'éternise.
  if (
    timer.status === 'paused' &&
    settings.pauseReminderMin !== null &&
    timer.pausedAt !== null &&
    !timer.pauseReminded &&
    now - timer.pausedAt >= settings.pauseReminderMin * 60_000
  ) {
    events.push({
      kind: 'pause',
      title: 'Toujours en pause',
      body: `En pause depuis ${settings.pauseReminderMin} min (session à ${formatHMS(elapsed)}). On reprend ?`,
      tag: 'pause',
      sticky: false,
    });
    timerPatch.pauseReminded = true;
  }

  // 5. Rappel quotidien : passé l'heure choisie, journée de travail non validée.
  if (
    settings.dailyReminderHour !== null &&
    new Date(now).getHours() >= settings.dailyReminderHour &&
    notified.dailyReminderFor !== today &&
    !running &&
    totalMs < goalMs &&
    isWorkday(today, settings.sprintWeek)
  ) {
    events.push({
      kind: 'daily',
      title: 'Rappel : 3h du jour',
      body: `Il te reste ${formatHMS(goalMs - totalMs)} pour valider la journée.`,
      tag: 'daily',
      sticky: false,
    });
    notifiedPatch.dailyReminderFor = today;
  }

  return { events, timerPatch, notifiedPatch };
}

export interface PlannedReminder {
  /** Instant de déclenchement (ms epoch). */
  at: number;
  event: ReminderEvent;
}

const DAY_MS = 86_400_000;
/** Marge après chaque seuil, pour être sûr qu'il est franchi au moment du test. */
const NUDGE_MS = 1000;

/**
 * Calcule à l'avance les rappels à venir, pour les confier au système (Android
 * endort le JavaScript d'une app en arrière-plan : il faut tout programmer).
 * Rejoue `checkReminders` à chaque instant candidat, en propageant ses drapeaux :
 * la planification ne peut donc jamais diverger du moteur temps réel.
 * Valable tant que l'état ne change pas : à reprogrammer à chaque modification.
 */
export function planReminders(data: AppData, now: number, horizonDays = 7): PlannedReminder[] {
  const { timer, settings } = data;
  const candidates: number[] = [];
  const elapsed = elapsedMs(timer, now);

  if (timer.status === 'running') {
    const toAt = (elapsedTarget: number) => now + (elapsedTarget - elapsed) + NUDGE_MS;
    if (timer.guided) {
      let acc = 0;
      for (const b of GUIDED_BLOCKS) {
        acc += b.minutes * 60_000;
        if (acc > elapsed) candidates.push(toAt(acc));
      }
    } else if (timer.targetMin !== null && !timer.targetNotified) {
      candidates.push(toAt(timer.targetMin * 60_000));
    }
    const left = DAILY_GOAL_SEC * 1000 - todayTotalMs(data, now);
    if (left > 0) candidates.push(now + left + NUDGE_MS);
  }

  if (timer.status === 'paused' && settings.pauseReminderMin !== null && timer.pausedAt !== null) {
    candidates.push(timer.pausedAt + settings.pauseReminderMin * 60_000 + NUDGE_MS);
  }

  if (settings.dailyReminderHour !== null) {
    for (let d = 0; d <= horizonDays; d++) {
      const day = new Date(now + d * DAY_MS);
      day.setHours(settings.dailyReminderHour, 0, 0, 0);
      candidates.push(day.getTime() + NUDGE_MS);
    }
  }

  // Ce qui est déjà dû est émis tout de suite par le moteur temps réel (app ouverte).
  const future = [...new Set(candidates)].filter((at) => at > now + 2 * NUDGE_MS).sort((a, b) => a - b);
  const advance = (state: AppData, at: number) => {
    const { events, timerPatch, notifiedPatch } = checkReminders(state, at);
    const next = {
      ...state,
      timer: { ...state.timer, ...timerPatch },
      notified: { ...state.notified, ...notifiedPatch },
    };
    return { events, next };
  };
  // On part de l'état tel qu'il sera une fois les rappels déjà dus émis.
  let state = advance(data, now).next;
  const plan: PlannedReminder[] = [];
  for (const at of future) {
    const step = advance(state, at);
    state = step.next;
    for (const event of step.events) plan.push({ at, event });
  }
  return plan;
}
