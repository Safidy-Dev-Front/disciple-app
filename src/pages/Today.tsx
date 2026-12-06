import {
  IonAlert,
  IonButton,
  IonContent,
  IonIcon,
  IonItem,
  IonList,
  IonPage,
  IonSelect,
  IonSelectOption,
} from '@ionic/react';
import {
  addOutline,
  browsersOutline,
  closeOutline,
  pauseOutline,
  playOutline,
  saveOutline,
  stopOutline,
} from 'ionicons/icons';
import { useMemo, useState } from 'react';

import { SourceBadge, StatusBadge } from '../components/Badges';
import Bar from '../components/Bar';
import { PillSwitch, RoundButton, TopBar } from '../components/Chrome';
import { CategorySelect, ProjectSelect } from '../components/Pickers';
import SessionEditor, { type EditorRequest } from '../components/SessionEditor';
import SessionList from '../components/SessionList';
import { CATEGORY_BY_ID, DAILY_GOAL_MIN, GUIDED_BLOCKS } from '../data/program';
import { useNow } from '../hooks/useNow';
import { unlockAudio } from '../lib/audio';
import { DAILY_GOAL_SEC, SPRINT_THRESHOLD_SEC, dayStatus, getDay, totalsByDay } from '../lib/stats';
import { dayKey, formatDuration, formatHMS, pad2, splitDay, timeOfDay, todayKey } from '../lib/time';
import { elapsedMs, guidedPosition } from '../lib/timer';
import { useMiniTimer } from '../mini/MiniTimerProvider';
import { useStore } from '../state/AppStore';
import { MIN_SESSION_SEC } from '../state/reducer';

const GOAL_MS = DAILY_GOAL_MIN * 60_000;
const TARGET_OPTIONS = [25, 50, 75, 90, 120];
const NO_TARGET = 'none';

const Today: React.FC = () => {
  const { data, dispatch } = useStore();
  const { timer, settings } = data;
  const running = timer.status === 'running';
  // 1 s quand le chrono tourne, sinon 30 s (suffisant pour le passage de minuit).
  const now = useNow(true, running ? 1000 : 30_000);
  const today = todayKey(now);
  const [editor, setEditor] = useState<EditorRequest | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [miniBlocked, setMiniBlocked] = useState(false);
  const mini = useMiniTimer();

  const byDay = useMemo(() => totalsByDay(data.sessions), [data.sessions]);
  const todaySessions = useMemo(() => data.sessions.filter((s) => s.date === today), [data.sessions, today]);
  const saved = getDay(byDay, today);

  const elapsed = elapsedMs(timer, now);
  const timerCountsToday =
    timer.status !== 'idle' && timer.sessionStartedAt !== null && dayKey(new Date(timer.sessionStartedAt)) === today;
  const totalMs = saved.total * 1000 + (timerCountsToday ? elapsed : 0);
  const totalSec = Math.floor(totalMs / 1000);
  const status = dayStatus(totalSec, today, today, settings.sprintWeek);
  const remainingMs = GOAL_MS - totalMs;
  const tone = totalSec >= SPRINT_THRESHOLD_SEC ? 'sprint' : totalSec >= DAILY_GOAL_SEC ? 'success' : 'primary';
  const guided = guidedPosition(elapsed);

  const start = () => {
    unlockAudio();
    dispatch({ type: 'timer/start', now: Date.now() });
    // Fenêtre flottante ouverte d'office (seulement en Picture-in-Picture : une popup
    // automatique serait intrusive). Le clic sur Démarrer sert de geste utilisateur.
    if (settings.autoMiniTimer && mini.mode === 'pip' && !mini.isOpen) void mini.open();
  };

  const toggleMini = async () => {
    if (mini.isOpen) return mini.close();
    setMiniBlocked(!(await mini.open()));
  };

  const setTarget = (value: unknown) => {
    const targetMin = typeof value === 'number' ? value : null;
    // Nouveau minuteur déjà dépassé : on ne sonne pas rétroactivement.
    const targetNotified = targetMin !== null && elapsed >= targetMin * 60_000;
    dispatch({ type: 'timer/configure', patch: { targetMin, targetNotified } });
  };

  const targetLeftMs = timer.targetMin !== null ? timer.targetMin * 60_000 - elapsed : null;

  const openSave = () => {
    const t = Date.now();
    if (running) dispatch({ type: 'timer/pause', now: t });
    const started = new Date(timer.sessionStartedAt ?? t);
    setEditor({
      mode: 'save-live',
      elapsedMs: elapsedMs(timer, t),
      date: dayKey(started),
      startTime: timeOfDay(started),
    });
  };

  const toggleGuided = (on: boolean) => {
    // En activant en cours de route, on ne ré-alerte pas les blocs déjà passés.
    dispatch({ type: 'timer/configure', patch: { guided: on, blocksNotified: guidedPosition(elapsed).completed } });
  };

  const [hh, mm, ss] = formatHMS(elapsed).split(':');
  const sec = Number(ss);
  const [weekday, dayMonth] = splitDay(today);
  const dayRatio = totalMs / GOAL_MS;
  const statusLabel = timer.status === 'running' ? 'En cours' : timer.status === 'paused' ? 'En pause' : 'Prête';

  return (
    <IonPage>
      <IonContent>
        <div className="page">
          <TopBar>
            <PillSwitch
              label="Mode de session"
              value={timer.guided ? 'guided' : 'free'}
              options={[
                { value: 'free', label: 'Libre' },
                { value: 'guided', label: 'Guidée 3h' },
              ]}
              onChange={(v) => toggleGuided(v === 'guided')}
            />
          </TopBar>

          {/* Chronomètre : gros chiffres heures / minutes, secondes en colonne */}
          <section className={`hero timer-${timer.status}`} aria-label="Chronomètre de session">
            <div className="hero-clock" role="timer" aria-label={formatHMS(elapsed)}>
              <span className="hero-num" aria-hidden="true">
                {hh}
              </span>
              <p className="hero-date">
                {weekday},
                <br />
                {dayMonth}
              </p>
              <span className="hero-num" aria-hidden="true">
                {mm}
              </span>
              <div className="hero-secs" aria-hidden="true">
                {/* Remonté à chaque seconde : la colonne glisse d'un cran vers le haut. */}
                <div key={sec} className="secs-roll">
                  <span>{pad2((sec + 58) % 60)}</span>
                  <span className="out">{pad2((sec + 59) % 60)}</span>
                  <span className="cur">{ss}</span>
                  <span>{pad2((sec + 1) % 60)}</span>
                  <span>{pad2((sec + 2) % 60)}</span>
                </div>
              </div>
            </div>

            <div className="hero-foot">
              <h1 className="hero-title">{CATEGORY_BY_ID[timer.categoryId].label}</h1>
              <div className="hero-meta">
                <span className={`dot dot-${timer.status}`}>{statusLabel}</span>
                {timer.guided && <span>Session guidée · 75 / 15 / 75 / 15</span>}
                {!timer.guided && targetLeftMs !== null && (
                  <span>
                    {timer.status === 'idle' ? (
                      `Minuteur ${timer.targetMin} min`
                    ) : targetLeftMs > 0 ? (
                      <>
                        Minuteur : reste <span className="mono">{formatHMS(targetLeftMs)}</span>
                      </>
                    ) : (
                      <strong className="target-done">Minuteur écoulé</strong>
                    )}
                  </span>
                )}
                {!timer.guided && targetLeftMs === null && <span>Chrono libre</span>}
              </div>
            </div>

            <div className="timer-actions">
              {timer.status === 'idle' && (
                <IonButton size="large" onClick={start}>
                  <IonIcon slot="start" icon={playOutline} />
                  Démarrer
                </IonButton>
              )}
              {timer.status === 'running' && (
                <IonButton
                  size="large"
                  color="medium"
                  onClick={() => dispatch({ type: 'timer/pause', now: Date.now() })}
                >
                  <IonIcon slot="start" icon={pauseOutline} />
                  Pause
                </IonButton>
              )}
              {timer.status === 'paused' && (
                <IonButton size="large" onClick={() => dispatch({ type: 'timer/resume', now: Date.now() })}>
                  <IonIcon slot="start" icon={playOutline} />
                  Reprendre
                </IonButton>
              )}
              {timer.status !== 'idle' && (
                <IonButton size="large" color="success" onClick={openSave} disabled={elapsed / 1000 < MIN_SESSION_SEC}>
                  <IonIcon slot="start" icon={saveOutline} />
                  Enregistrer
                </IonButton>
              )}
              {timer.status === 'paused' && (
                <IonButton fill="clear" color="danger" onClick={() => setConfirmDiscard(true)}>
                  <IonIcon slot="start" icon={stopOutline} />
                  Abandonner
                </IonButton>
              )}
            </div>
            {timer.status !== 'idle' && elapsed / 1000 < MIN_SESSION_SEC && (
              <p className="muted small center-text">Enregistrement possible après 1 minute.</p>
            )}
          </section>

          {/* Progression du jour : la carte noire « active » */}
          <section className={`row-card is-active day-card tone-${tone}`}>
            <div className="row-main">
              <div className="row-left">
                <span className="row-eyebrow">
                  sur 03:00:00 · <StatusBadge status={status} />
                </span>
                <span className="row-title">Total du jour</span>
              </div>
              <span className="row-value mono">{formatHMS(totalMs).slice(0, 5)}</span>
            </div>
            <Bar value={dayRatio} tone="ink" height={3} label="Progression du jour" />
            <p className="day-card-foot">
              {remainingMs > 0 ? (
                <>
                  Reste <strong className="mono">{formatHMS(remainingMs)}</strong> pour valider la journée
                </>
              ) : (
                <>
                  Objectif atteint · <strong className="mono">+{formatHMS(-remainingMs)}</strong>
                </>
              )}
            </p>
          </section>
          <div className="split">
            <span>
              <SourceBadge session={{ source: 'live', adjusted: false }} /> {formatDuration(saved.live)}
            </span>
            <span>
              <SourceBadge session={{ source: 'manual', adjusted: false }} /> {formatDuration(saved.manual)}
            </span>
            {timerCountsToday && <span className="muted">+ {formatDuration(elapsed / 1000)} en cours</span>}
          </div>

          {/* Paramètres de la session */}
          <IonList inset className="form-list">
            <IonItem>
              <CategorySelect
                value={timer.categoryId}
                onChange={(v) => dispatch({ type: 'timer/configure', patch: { categoryId: v } })}
              />
            </IonItem>
            <IonItem>
              <ProjectSelect
                value={timer.projectId}
                onChange={(v) => dispatch({ type: 'timer/configure', patch: { projectId: v } })}
              />
            </IonItem>
            {!timer.guided && (
              <IonItem>
                <IonSelect
                  label="Minuteur (mode libre)"
                  labelPlacement="stacked"
                  interface="popover"
                  value={timer.targetMin ?? NO_TARGET}
                  onIonChange={(e) => setTarget(e.detail.value)}
                >
                  <IonSelectOption value={NO_TARGET}>Aucun — chrono libre</IonSelectOption>
                  {TARGET_OPTIONS.map((m) => (
                    <IonSelectOption key={m} value={m}>
                      {m} min
                    </IonSelectOption>
                  ))}
                </IonSelect>
              </IonItem>
            )}
          </IonList>
          <div className="mini-toggle">
            <IonButton size="small" fill="outline" onClick={() => void toggleMini()}>
              <IonIcon slot="start" icon={mini.isOpen ? closeOutline : browsersOutline} />
              {mini.isOpen ? 'Fermer le mini-minuteur' : 'Mini-minuteur flottant'}
            </IonButton>
            {miniBlocked && (
              <p className="muted small center-text">
                Fenêtre bloquée par le navigateur : autorise les popups pour ce site.
              </p>
            )}
          </div>

          {/* Blocs guidés */}
          {timer.guided && (
            <section className="rows guided">
              {GUIDED_BLOCKS.map((b, i) => {
                const done = i < guided.completed;
                const active = timer.status !== 'idle' && i === guided.index;
                return (
                  <div
                    key={b.key}
                    className={`row-card block-${b.kind}${done ? ' is-done' : ''}${active ? ' is-active' : ''}`}
                  >
                    <div className="row-main">
                      <div className="row-left">
                        <span className="row-eyebrow">
                          {String(i + 1).padStart(2, '0')} · {b.subtitle}
                        </span>
                        <span className="row-title">{b.title}</span>
                      </div>
                      <span className="row-value mono">
                        {active ? formatHMS(guided.blockRemainingMs).slice(3) : done ? '✓' : `${b.minutes}′`}
                      </span>
                      {b.kind !== 'work' && <span className="row-flag sun" aria-hidden="true" />}
                    </div>
                    {active && (
                      <Bar
                        value={guided.blockElapsedMs / guided.blockDurationMs}
                        tone="ink"
                        height={3}
                        label={`Avancement ${b.title}`}
                      />
                    )}
                  </div>
                );
              })}
              {guided.completed >= GUIDED_BLOCKS.length && (
                <p className="guided-done">Les 4 blocs sont terminés : enregistre ta session.</p>
              )}
            </section>
          )}

          {/* Sessions du jour */}
          <div className="section-head">
            <h2 className="display-title">Sessions du jour</h2>
            <RoundButton
              icon={addOutline}
              label="Ajout manuel"
              onClick={() => setEditor({ mode: 'add', date: today })}
            />
          </div>
          <SessionList
            sessions={todaySessions}
            onEdit={(s) => setEditor({ mode: 'edit', session: s })}
            emptyText="Rien d'enregistré aujourd'hui. Lance le chrono !"
          />
        </div>

        <SessionEditor request={editor} onDismiss={() => setEditor(null)} />
        <IonAlert
          isOpen={confirmDiscard}
          header="Abandonner la session ?"
          message={`Les ${formatHMS(elapsed)} chronométrées ne seront pas enregistrées.`}
          buttons={[
            { text: 'Garder', role: 'cancel' },
            { text: 'Abandonner', role: 'destructive', handler: () => dispatch({ type: 'timer/discard' }) },
          ]}
          onDidDismiss={() => setConfirmDiscard(false)}
        />
      </IonContent>
    </IonPage>
  );
};

export default Today;
