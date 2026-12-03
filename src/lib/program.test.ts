import { describe, expect, test } from 'vitest';

import { reducer } from '../state/reducer';
import { createEmptyData, parseAppData } from '../storage/schema';
import type { AppData, Session } from '../types';

import { mergeImportedData, parseBackup, serializeBackup } from './backup';
import { formatPeriod } from './time';

const session = (id: string, projectId: string | null): Session => ({
  id,
  date: '2027-01-04',
  startTime: '09:00',
  durationSec: 3600,
  categoryId: 'design',
  projectId,
  source: 'live',
  adjusted: false,
  label: '',
  note: '',
  createdAt: 0,
});

describe('programme éditable', () => {
  test('ajouter, modifier, réordonner un projet', () => {
    let s = reducer(createEmptyData(), {
      type: 'project/add',
      project: { id: 'p6', name: 'Nouveau', stack: [], status: 'upcoming', progress: 0 },
    });
    expect(s.program.projects).toHaveLength(6);
    s = reducer(s, {
      type: 'project/update',
      id: 'p6',
      patch: { name: 'Sound Lab', stack: ['WebAudio'], progress: 140 },
    });
    expect(s.program.projects[5]).toMatchObject({ name: 'Sound Lab', stack: ['WebAudio'], progress: 100 });
    s = reducer(s, { type: 'project/move', id: 'p6', delta: -1 });
    expect(s.program.projects[4].id).toBe('p6');
    expect(reducer(s, { type: 'project/move', id: 'liquid-memories', delta: -1 })).toBe(s);
  });

  test('supprimer un projet détache ses sessions et le chrono', () => {
    let s: AppData = { ...createEmptyData(), sessions: [session('a', 'beyond-space'), session('b', null)] };
    s = reducer(s, { type: 'timer/configure', patch: { projectId: 'beyond-space' } });
    s = reducer(s, { type: 'project/delete', id: 'beyond-space' });
    expect(s.program.projects.some((p) => p.id === 'beyond-space')).toBe(false);
    expect(s.sessions).toHaveLength(2);
    expect(s.sessions.every((x) => x.projectId === null)).toBe(true);
    expect(s.timer.projectId).toBeNull();
  });

  test('les périodes restent triées par date', () => {
    let s = reducer(createEmptyData(), {
      type: 'quarter/upsert',
      quarter: { id: 'q0', label: 'Q0', title: 'Préparation', start: '2026-12-01', end: '2026-12-31' },
    });
    expect(s.program.quarters[0].id).toBe('q0');
    s = reducer(s, { type: 'quarter/upsert', quarter: { ...s.program.quarters[0], title: 'Warm-up' } });
    expect(s.program.quarters).toHaveLength(5);
    expect(s.program.quarters[0].title).toBe('Warm-up');
    s = reducer(s, { type: 'quarter/delete', id: 'q0' });
    expect(s.program.quarters).toHaveLength(4);
  });

  test('migration v1 : statut des projets conservé', () => {
    const data = parseAppData({
      version: 1,
      sessions: [session('a', 'type-in-motion')],
      projects: { 'type-in-motion': { status: 'in_progress', progress: 40 } },
    });
    expect(data.version).toBe(2);
    expect(data.program.projects.find((p) => p.id === 'type-in-motion')).toMatchObject({
      status: 'in_progress',
      progress: 40,
    });
    expect(data.sessions[0].projectId).toBe('type-in-motion');
  });

  test('une session vers un projet inconnu est détachée au chargement', () => {
    const data = parseAppData({ ...createEmptyData(), sessions: [session('a', 'ghost')] });
    expect(data.sessions[0].projectId).toBeNull();
  });

  test('formatPeriod', () => {
    expect(formatPeriod('2027-01-01', '2027-03-31')).toBe('Jan – Mar 2027');
    expect(formatPeriod('2026-11-01', '2027-02-28')).toBe('Nov 2026 – Fév 2027');
  });
});

describe('sauvegarde export / import', () => {
  test('aller-retour complet', () => {
    let s: AppData = { ...createEmptyData(), sessions: [session('a', 'liquid-memories')] };
    s = reducer(s, { type: 'program/rename', title: 'Roadmap 2028' });
    const parsed = parseBackup(serializeBackup(s, 0));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.program.title).toBe('Roadmap 2028');
    expect(parsed.data.sessions).toEqual(s.sessions);
    expect(parsed.summary).toMatchObject({ sessions: 1, projects: 5, quarters: 4 });
  });

  test('refuse un fichier qui n’est pas une sauvegarde', () => {
    expect(parseBackup('pas du json').ok).toBe(false);
    expect(parseBackup('{"foo": 1}').ok).toBe(false);
  });

  test('accepte un ancien export v1', () => {
    const parsed = parseBackup(JSON.stringify({ app: 'x', version: 1, sessions: [session('a', null)], projects: {} }));
    expect(parsed.ok && parsed.data.sessions.length).toBe(1);
  });

  test('garde la permission de notification de cet appareil', () => {
    const current = createEmptyData();
    current.settings.notifications = false;
    const imported = createEmptyData();
    imported.settings.notifications = true;
    imported.settings.sound = false;
    const merged = mergeImportedData(current, imported);
    expect(merged.settings).toMatchObject({ notifications: false, sound: false });
  });
});
