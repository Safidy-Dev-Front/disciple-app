import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

import type { PlannedReminder } from '../state/reminders';

/**
 * Notifications système, sans serveur push.
 * - Web : API Notification, émises tant qu'un onglet (ou le mini-minuteur) est ouvert.
 * - Android (Capacitor) : la WebView n'a pas l'API Notification et le JavaScript est
 *   endormi en arrière-plan ; on passe donc par les notifications locales natives,
 *   programmées à l'avance (voir `syncScheduledReminders`).
 */
export type PermissionState = NotificationPermission | 'unsupported';

export const isNative = Capacitor.isNativePlatform();

const CHANNEL_ID = 'reminders';
/** Plage d'identifiants des rappels programmés (annulés / reprogrammés en bloc). */
const PLANNED_ID_BASE = 1000;
const PLANNED_MAX = 50;
let immediateId = 0;
const nextImmediateId = (): number => (immediateId = (immediateId % (PLANNED_ID_BASE - 1)) + 1);
let channelReady: Promise<void> | null = null;

function ensureChannel(): Promise<void> {
  channelReady ??= LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: 'Rappels de session',
    description: 'Fin de bloc, minuteur, 3 h validées, pause, rappel du soir',
    importance: 4,
    visibility: 1,
    vibration: true,
  }).catch((err) => {
    channelReady = null;
    console.warn('[notify] canal impossible', err);
  });
  return channelReady;
}

/** État connu sans attendre (web). Sur Android, utiliser `checkNotificationPermission`. */
export function notificationPermission(): PermissionState {
  if (isNative) return 'default';
  return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';
}

export async function checkNotificationPermission(): Promise<PermissionState> {
  if (!isNative) return notificationPermission();
  try {
    const { display } = await LocalNotifications.checkPermissions();
    return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default';
  } catch {
    return 'unsupported';
  }
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  if (isNative) {
    try {
      const { display } = await LocalNotifications.requestPermissions();
      if (display === 'granted') await ensureChannel();
      return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default';
    } catch {
      return 'unsupported';
    }
  }
  if (notificationPermission() === 'unsupported') return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Android 12+ : alarmes exactes (sinon les rappels peuvent arriver avec quelques minutes de retard). */
export async function exactAlarmsGranted(): Promise<boolean> {
  if (!isNative) return true;
  try {
    return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted';
  } catch {
    return true;
  }
}

/** Ouvre l'écran système « Alarmes et rappels ». */
export async function requestExactAlarms(): Promise<boolean> {
  try {
    return (await LocalNotifications.changeExactNotificationSetting()).exact_alarm === 'granted';
  } catch {
    return false;
  }
}

export interface SystemNotification {
  title: string;
  body: string;
  /** Une notification de même tag remplace la précédente au lieu de s'empiler. */
  tag: string;
  /** Reste affichée jusqu'à interaction (fin de bloc, minuteur écoulé). */
  sticky?: boolean;
}

export async function showSystemNotification(n: SystemNotification): Promise<boolean> {
  if (isNative) {
    if ((await checkNotificationPermission()) !== 'granted') return false;
    try {
      await ensureChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: nextImmediateId(),
            title: n.title,
            body: n.body,
            channelId: CHANNEL_ID,
            autoCancel: true,
            group: n.tag,
          },
        ],
      });
      return true;
    } catch (err) {
      console.warn('[notify] notification impossible', err);
      return false;
    }
  }

  if (notificationPermission() !== 'granted') return false;
  const options: NotificationOptions = {
    body: n.body,
    tag: n.tag,
    icon: '/favicon.png',
    requireInteraction: n.sticky ?? false,
  };
  try {
    // En production, le service worker gère le clic (refocus de l'app).
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg?.active) {
      await reg.showNotification(n.title, options);
      return true;
    }
    const notification = new Notification(n.title, options);
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch (err) {
    console.warn('[notify] notification impossible', err);
    return false;
  }
}

/**
 * Android : remplace les rappels programmés par le nouveau plan. Appelé à chaque
 * changement d'état (démarrage, pause, réglages, session enregistrée…). Liste vide
 * = tout annuler. Sans effet sur le web (le moteur temps réel suffit).
 */
export async function syncScheduledReminders(plan: PlannedReminder[]): Promise<void> {
  if (!isNative) return;
  try {
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter((n) => n.id >= PLANNED_ID_BASE);
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
    if (plan.length === 0 || (await checkNotificationPermission()) !== 'granted') return;

    await ensureChannel();
    // Sans l'autorisation « alarmes exactes », on programme en inexact plutôt que
    // de laisser le plugin ouvrir l'écran des réglages à chaque reprogrammation.
    const exact = await exactAlarmsGranted();
    await LocalNotifications.schedule({
      notifications: plan.slice(0, PLANNED_MAX).map((p, i) => ({
        id: PLANNED_ID_BASE + i,
        title: p.event.title,
        body: p.event.body,
        channelId: CHANNEL_ID,
        autoCancel: true,
        group: p.event.tag,
        isExactNotification: exact,
        schedule: { at: new Date(p.at), allowWhileIdle: true },
      })),
    });
  } catch (err) {
    console.warn('[notify] programmation impossible', err);
  }
}
