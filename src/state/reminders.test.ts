import { describe, expect, test } from 'vitest';

import { createEmptyData, parseAppData } from '../storage/schema';
import type { AppData } from '../types';

import { reducer } from './reducer';
import { checkReminders, planReminders } from './reminders';

const MIN = 60_000;
// Mercredi 6 janvier 2027, 10:00 (heure locale)
const T0 = new Date(2027, 0, 6, 10, 0).getTime();

const run = (data: AppData, now: number) => {
  const r = checkReminders(data, now);
  const next: AppData = {
    ...data,
    timer: { ...data.timer, ...r.timerPatch },
    notified: { ...data.notified, ...r.notifiedPatch },
  };
  return { kinds: r.events.map((e) => e.kind), next };
};

const started = (patch: Partial<AppData['timer']> = {}): AppData => {
  const d = reducer(createEmptyData(), { type: 'timer/configure', patch });
  return reducer({ ...d, settings: { ...d.settings, dailyReminderHour: null } }, { type: 'timer/start', now: T0 });
};

describe('moteur de rappels', () => {
  test('fin de bloc guidé : une seule alerte par bloc, même après une longue veille', () => {
    const d = started({ guided: true });
    expect(run(d, T0 + 74 * MIN).kinds).toEqual([]);
    const a = run(d, T0 + 76 * MIN);
    expect(a.kinds).toEqual(['block']);
    expect(run(a.next, T0 + 77 * MIN).kinds).toEqual([]);
    // Réveil après 2 h : blocs 2 et 3 terminés → une seule alerte
    const b = run(a.next, T0 + 170 * MIN);
    expect(b.kinds).toEqual(['block']);
    expect(b.next.timer.blocksNotified).toBe(3);
  });

  test('minuteur du mode libre écoulé', () => {
    const d = started({ targetMin: 50 });
    expect(run(d, T0 + 49 * MIN).kinds).toEqual([]);
    const a = run(d, T0 + 50 * MIN);
    expect(a.kinds).toEqual(['target']);
    expect(run(a.next, T0 + 60 * MIN).kinds).toEqual([]);
  });

  test('3h validées : une fois par jour, sessions enregistrées incluses', () => {
    let d = started();
    d = {
      ...d,
      sessions: parseAppData({
        sessions: [{ id: 'a', date: '2027-01-06', durationSec: 150 * 60, categoryId: 'study', startTime: '07:00' }],
      }).sessions,
    };
    expect(run(d, T0 + 29 * MIN).kinds).toEqual([]);
    const a = run(d, T0 + 30 * MIN);
    expect(a.kinds).toEqual(['goal']);
    expect(run(a.next, T0 + 40 * MIN).kinds).toEqual([]);
  });

  test('pause trop longue', () => {
    let d = started();
    d = reducer(d, { type: 'timer/pause', now: T0 + 20 * MIN });
    expect(run(d, T0 + 34 * MIN).kinds).toEqual([]);
    const a = run(d, T0 + 35 * MIN);
    expect(a.kinds).toEqual(['pause']);
    expect(run(a.next, T0 + 60 * MIN).kinds).toEqual([]);
    // Reprendre puis re-pauser réarme le rappel
    let e = reducer(a.next, { type: 'timer/resume', now: T0 + 61 * MIN });
    e = reducer(e, { type: 'timer/pause', now: T0 + 62 * MIN });
    expect(run(e, T0 + 77 * MIN).kinds).toEqual(['pause']);
  });

  test('rappel du soir : jour ouvré non validé, chrono arrêté, une fois', () => {
    const d = createEmptyData(); // rappel par défaut à 19 h
    const evening = new Date(2027, 0, 6, 19, 5).getTime();
    expect(run(d, new Date(2027, 0, 6, 18, 0).getTime()).kinds).toEqual([]);
    const a = run(d, evening);
    expect(a.kinds).toEqual(['daily']);
    expect(run(a.next, evening + 30 * MIN).kinds).toEqual([]);
    // Dimanche : pas de rappel
    expect(run(d, new Date(2027, 0, 10, 19, 5).getTime()).kinds).toEqual([]);
  });

  test('les anciennes données sans réglages de notification restent valides', () => {
    const old = parseAppData({ settings: { sprintWeek: true, sound: false }, timer: { status: 'idle' } });
    expect(old.settings).toMatchObject({ sprintWeek: true, notifications: false, dailyReminderHour: 19 });
    expect(old.notified).toEqual({ goalFor: null, dailyReminderFor: null });
    expect(parseAppData({ settings: { dailyReminderHour: null } }).settings.dailyReminderHour).toBeNull();
  });
});

describe('planification des rappels (notifications natives)', () => {
  const at = (plan: ReturnType<typeof planReminders>) => plan.map((p) => [p.event.kind, (p.at - T0) / MIN]);

  test('session guidée : fin de chaque bloc puis 3 h validées, aux bons instants', () => {
    const d = started({ guided: true });
    const plan = planReminders(d, T0 + 10 * MIN);
    expect(plan.map((p) => p.event.kind)).toEqual(['block', 'block', 'block', 'block', 'goal']);
    expect(plan.map((p) => Math.round((p.at - T0) / MIN))).toEqual([75, 90, 165, 180, 180]);
  });

  test('minuteur libre : une seule notification, rien si déjà écoulé', () => {
    const d = started({ targetMin: 50 });
    expect(
      planReminders(d, T0)
        .filter((p) => p.event.kind === 'target')
        .map((p) => Math.round((p.at - T0) / MIN)),
    ).toEqual([50]);
    expect(planReminders(d, T0 + 60 * MIN).some((p) => p.event.kind === 'target')).toBe(false);
  });

  test('pause trop longue programmée depuis le début de la pause', () => {
    let d = started();
    d = { ...d, settings: { ...d.settings, pauseReminderMin: 15 } };
    d = reducer(d, { type: 'timer/pause', now: T0 + 20 * MIN });
    expect(at(planReminders(d, T0 + 21 * MIN))).toEqual([['pause', 35 + 1 / 60]]);
  });

  test('rappel du soir : jours de travail seulement, pas pour aujourd’hui si déjà passé', () => {
    const d = { ...createEmptyData() };
    d.settings = { ...d.settings, dailyReminderHour: 19 };
    // Mercredi 10:00 → mer, jeu, ven, puis lun, mar, mer suivants (week-end exclu)
    const plan = planReminders(d, T0, 7);
    const days = plan.map((p) => new Date(p.at).getDay());
    expect(days).toEqual([3, 4, 5, 1, 2, 3]);
    expect(plan.every((p) => new Date(p.at).getHours() === 19)).toBe(true);
    // Mercredi 20:00 : celui du jour est déjà dû (moteur temps réel), pas reprogrammé
    expect(new Date(planReminders(d, T0 + 10 * 60 * MIN, 7)[0].at).getDay()).toBe(4);
  });

  test('chrono à l’arrêt sans rappel du soir : rien à programmer', () => {
    const d = parseAppData(createEmptyData());
    expect(planReminders({ ...d, settings: { ...d.settings, dailyReminderHour: null } }, T0)).toEqual([]);
  });
});
