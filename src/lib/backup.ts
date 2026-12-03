import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

import { parseAppData } from '../storage/schema';
import type { AppData } from '../types';

import { todayKey } from './time';

/** Marqueur du format de sauvegarde, pour refuser un JSON quelconque à l'import. */
export const BACKUP_FORMAT = 'discipline-backup';
const APP_NAME = 'Discipline 2027 — Creative Dev';

export function backupFileName(now: number = Date.now()): string {
  return `discipline-backup-${todayKey(now)}.json`;
}

export function serializeBackup(data: AppData, now: number = Date.now()): string {
  const payload = { format: BACKUP_FORMAT, app: APP_NAME, exportedAt: new Date(now).toISOString(), ...data };
  return JSON.stringify(payload, null, 2);
}

export interface BackupSummary {
  sessions: number;
  projects: number;
  quarters: number;
  exportedAt: string | null;
}

export type ParsedBackup = { ok: true; data: AppData; summary: BackupSummary } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Lit un fichier de sauvegarde. Accepte aussi les anciens exports (sans `format`,
 * schéma v1) tant qu'ils contiennent une liste de sessions.
 */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "Ce fichier n'est pas un JSON valide." };
  }
  if (!isObj(raw) || (raw.format !== BACKUP_FORMAT && !Array.isArray(raw.sessions))) {
    return { ok: false, error: "Ce fichier n'est pas une sauvegarde Discipline." };
  }
  const data = parseAppData(raw);
  return {
    ok: true,
    data,
    summary: {
      sessions: data.sessions.length,
      projects: data.program.projects.length,
      quarters: data.program.quarters.length,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : null,
    },
  };
}

/**
 * Remplace les données locales par celles d'une sauvegarde, en gardant les
 * réglages propres à cet appareil (la permission de notification ne se transfère pas).
 */
export function mergeImportedData(current: AppData, imported: AppData): AppData {
  return {
    ...imported,
    settings: { ...imported.settings, notifications: current.settings.notifications },
    notified: current.notified,
  };
}

export type ExportResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Android / iOS : écrit le fichier dans le cache puis ouvre la feuille de partage
 * (Drive, e-mail, Fichiers, Bluetooth…). Web : téléchargement direct.
 */
export async function exportBackup(data: AppData, now: number = Date.now()): Promise<ExportResult> {
  const json = serializeBackup(data, now);
  const name = backupFileName(now);

  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({
      path: name,
      data: json,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    try {
      await Share.share({ title: 'Sauvegarde Discipline', files: [uri], dialogTitle: 'Enregistrer la sauvegarde' });
      return 'shared';
    } catch (err) {
      // L'utilisateur a fermé la feuille de partage : ce n'est pas une erreur.
      if (err instanceof Error && /cancel/i.test(err.message)) return 'cancelled';
      throw err;
    }
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
