import { IonButton, IonContent, IonIcon, IonPage } from '@ionic/react';
import { addOutline, checkmarkCircle, ellipseOutline, flame } from 'ionicons/icons';
import { Fragment, useMemo, useState } from 'react';

import { StatusBadge } from '../components/Badges';
import Bar from '../components/Bar';
import { PillSwitch, RoundButton, TopBar } from '../components/Chrome';
import NotificationSettings from '../components/NotificationSettings';
import SessionEditor, { type EditorRequest } from '../components/SessionEditor';
import SessionList from '../components/SessionList';
import { SPRINT_WEEK_GOAL_H, THEORY_TARGET, WEEK_GOAL_H } from '../data/program';
import { useNow } from '../hooks/useNow';
import {
  DAILY_GOAL_SEC,
  computeStreak,
  isValidated,
  lastNDays,
  ratioOf,
  totalsByDay,
  weekDays,
  type Ratio,
} from '../lib/stats';
import {
  addDays,
  formatDayLong,
  formatDayShort,
  formatDuration,
  formatHoursDecimal,
  todayKey,
  weekStart,
} from '../lib/time';
import { useStore } from '../state/AppStore';

const PAGE_SIZE = 30;

const RatioRow: React.FC<{ title: string; ratio: Ratio }> = ({ title, ratio }) => {
  const theoryPct = Math.round(ratio.theoryShare * 100);
  const delta = ratio.theoryShare - THEORY_TARGET;
  const verdict =
    ratio.total === 0
      ? 'Pas encore de données'
      : Math.abs(delta) <= 0.05
        ? 'Dans la cible 30 / 70'
        : delta > 0
          ? `Trop de théorie (+${Math.round(delta * 100)} pts)`
          : `Pas assez de théorie (${Math.round(delta * 100)} pts)`;
  return (
    <div className="ratio-row">
      <div className="ratio-head">
        <span>{title}</span>
        <span className="mono small">{ratio.total ? `${theoryPct} % / ${100 - theoryPct} %` : '—'}</span>
      </div>
      <Bar
        value={ratio.theoryShare}
        tone={ratio.total ? 'theory' : 'muted'}
        height={10}
        markers={[{ at: THEORY_TARGET, label: '30 %' }]}
        label={`Théorie ${theoryPct} %`}
      />
      <div className="ratio-legend small">
        <span className="legend-theory">Théorie {formatDuration(ratio.theory)}</span>
        <span className="legend-practice">Pratique {formatDuration(ratio.practice)}</span>
      </div>
      <p className={`ratio-verdict small ${ratio.total && Math.abs(delta) <= 0.05 ? 'ok' : ''}`}>{verdict}</p>
    </div>
  );
};

const Week: React.FC = () => {
  const { data, dispatch } = useStore();
  const { sessions, settings } = data;
  // Rafraîchit la date une fois par minute (passage de minuit).
  const now = useNow(true, 60_000);
  const today = todayKey(now);
  const [editor, setEditor] = useState<EditorRequest | null>(null);
  const [limitDays, setLimitDays] = useState(PAGE_SIZE);

  const byDay = useMemo(() => totalsByDay(sessions), [sessions]);
  const week = useMemo(() => weekDays(byDay, today, settings.sprintWeek), [byDay, today, settings.sprintWeek]);
  const last7 = useMemo(() => lastNDays(byDay, today, 7, settings.sprintWeek), [byDay, today, settings.sprintWeek]);
  const streak = useMemo(() => computeStreak(byDay, today, settings.sprintWeek), [byDay, today, settings.sprintWeek]);

  const monday = weekStart(today);
  const weekSessions = useMemo(
    () => sessions.filter((s) => s.date >= monday && s.date <= today),
    [sessions, monday, today],
  );
  const weekRatio = useMemo(() => ratioOf(weekSessions), [weekSessions]);
  const allRatio = useMemo(() => ratioOf(sessions), [sessions]);

  const weekSec = week.reduce((acc, d) => acc + d.totals.total, 0);
  const goalH = settings.sprintWeek ? SPRINT_WEEK_GOAL_H : WEEK_GOAL_H;
  const scaleSec = Math.max(SPRINT_WEEK_GOAL_H * 3600, weekSec);
  const remainingSec = goalH * 3600 - weekSec;
  const validatedDays = week.filter((d) => isValidated(d.status)).length;

  const cutoff = addDays(today, -(limitDays - 1));
  const visibleSessions = sessions.filter((s) => s.date >= cutoff);
  const grouped = useMemo(() => {
    const map = new Map<string, typeof visibleSessions>();
    for (const s of visibleSessions) map.set(s.date, [...(map.get(s.date) ?? []), s]);
    return [...map.entries()];
  }, [visibleSessions]);
  const hasMore = sessions.some((s) => s.date < cutoff);

  const goalSec = goalH * 3600;
  const [weekH, weekDec] = formatHoursDecimal(weekSec).replace(' h', '').split(',');

  return (
    <IonPage>
      <IonContent>
        <div className="page">
          <TopBar>
            <PillSwitch
              label="Rythme de la semaine"
              value={settings.sprintWeek ? 'sprint' : 'normal'}
              options={[
                { value: 'normal', label: '5 j' },
                { value: 'sprint', label: 'Sprint 6 j' },
              ]}
              onChange={(v) => dispatch({ type: 'settings/update', patch: { sprintWeek: v === 'sprint' } })}
            />
          </TopBar>

          {/* Cumul de la semaine en très gros */}
          <section className="hero week-hero">
            <div className="hero-clock week-clock">
              <span className="hero-num">
                {weekH}
                {weekDec && <small>,{weekDec}</small>}
              </span>
              <p className="hero-date">
                heures
                <br />
                sur {goalH} h
              </p>
            </div>
            <div className="hero-foot">
              <h1 className="hero-title">Semaine du {formatDayShort(monday)}</h1>
              <div className="hero-meta">
                <span>
                  {validatedDays}/{settings.sprintWeek ? 6 : 5} jours à 3h
                </span>
                <span>
                  {remainingSec > 0
                    ? `Reste ${formatDuration(remainingSec)}`
                    : `Objectif atteint (+${formatDuration(-remainingSec)})`}
                </span>
              </div>
            </div>
            <Bar
              value={weekSec / scaleSec}
              tone={weekSec >= goalSec ? 'success' : 'ink'}
              height={4}
              label="Cumul de la semaine"
              markers={[
                { at: (WEEK_GOAL_H * 3600) / scaleSec, label: '15 h' },
                { at: (SPRINT_WEEK_GOAL_H * 3600) / scaleSec, label: '18 h' },
              ]}
            />
            <div className="week-strip">
              {week.map((d) => (
                <div key={d.key} className={`week-day status-${d.status}${d.key === today ? ' is-today' : ''}`}>
                  <span className="small">{formatDayShort(d.key).split(' ')[0]}</span>
                  <IonIcon icon={isValidated(d.status) ? checkmarkCircle : ellipseOutline} />
                  <span className="mono tiny">{d.totals.total ? formatDuration(d.totals.total) : '—'}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Série */}
          <section className="row-card is-active">
            <div className="row-main">
              <div className="row-left">
                <span className="row-eyebrow">Record {streak.best} · repos sans casser la série</span>
                <span className="row-title">Série en cours</span>
              </div>
              <span className="row-value mono">
                <IonIcon icon={flame} className="streak-icon" aria-hidden="true" />
                {streak.current} j
              </span>
            </div>
          </section>

          {/* 7 derniers jours */}
          <h2 className="display-title section-gap">7 derniers jours</h2>
          <div className="rows">
            {last7.map((d) => (
              <div key={d.key} className={`row-card${d.key === today ? ' is-active' : ''}`}>
                <div className="row-main">
                  <div className="row-left">
                    <span className="row-eyebrow">
                      <StatusBadge status={d.status} />
                    </span>
                    <span className="row-title day-title">{formatDayShort(d.key)}</span>
                  </div>
                  <span className="row-value mono">{formatDuration(d.totals.total)}</span>
                  {isValidated(d.status) && (
                    <span className={`row-flag ${d.status === 'sprint' ? 'sun' : 'check'}`} aria-hidden="true" />
                  )}
                </div>
                <Bar
                  value={d.totals.total / DAILY_GOAL_SEC}
                  tone={d.status === 'sprint' ? 'sprint' : d.status === 'validated' ? 'success' : 'ink'}
                  height={3}
                />
              </div>
            ))}
          </div>

          {/* Ratio théorie / pratique */}
          <h2 className="display-title section-gap">Théorie / Pratique</h2>
          <section className="card">
            <div className="card-head">
              <h2>Répartition</h2>
              <span className="muted small">repère 30 % / 70 %</span>
            </div>
            <RatioRow title="Cette semaine" ratio={weekRatio} />
            <RatioRow title="Depuis le début" ratio={allRatio} />
          </section>

          <NotificationSettings />

          {/* Sessions */}
          <div className="section-head">
            <h2 className="display-title">Sessions</h2>
            <RoundButton icon={addOutline} label="Ajout manuel" onClick={() => setEditor({ mode: 'add' })} />
          </div>
          {grouped.length === 0 ? (
            <p className="empty">Aucune session sur cette période.</p>
          ) : (
            <p className="hint">Touche une session pour la modifier, glisse vers la gauche pour supprimer.</p>
          )}
          {grouped.map(([date, list]) => (
            <Fragment key={date}>
              <h3 className="group-title">
                {formatDayLong(date)}
                <span className="mono muted">{formatDuration(list.reduce((a, s) => a + s.durationSec, 0))}</span>
              </h3>
              <SessionList sessions={list} showHint={false} onEdit={(s) => setEditor({ mode: 'edit', session: s })} />
            </Fragment>
          ))}
          {hasMore && (
            <IonButton expand="block" fill="clear" onClick={() => setLimitDays((n) => n + PAGE_SIZE)}>
              Afficher {PAGE_SIZE} jours de plus
            </IonButton>
          )}
        </div>
        <SessionEditor request={editor} onDismiss={() => setEditor(null)} />
      </IonContent>
    </IonPage>
  );
};

export default Week;
