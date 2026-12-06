import { IonAlert, IonButton, IonContent, IonIcon, IonPage, IonToast } from '@ionic/react';
import {
  addOutline,
  cloudDownloadOutline,
  cloudUploadOutline,
  createOutline,
  flaskOutline,
  refreshOutline,
  trashOutline,
} from 'ionicons/icons';
import { useMemo, useRef, useState } from 'react';

import { ProjectStatusBadge } from '../components/Badges';
import Bar from '../components/Bar';
import { RoundButton, TopBar } from '../components/Chrome';
import ProjectEditor from '../components/ProjectEditor';
import QuarterEditor, { type QuarterTarget } from '../components/QuarterEditor';
import { createDefaultProgram } from '../data/program';
import { useNow } from '../hooks/useNow';
import { exportBackup, mergeImportedData, parseBackup, type ParsedBackup } from '../lib/backup';
import { newId } from '../lib/id';
import { buildSeedData } from '../lib/seed';
import { currentQuarter, quarterTotalSec, totalsByProject } from '../lib/stats';
import { formatDuration, formatHoursDecimal, formatPeriod, parseDayKey, todayKey } from '../lib/time';
import { useStore } from '../state/AppStore';
import { createEmptyData, parseAppData } from '../storage/schema';
import type { ProjectId, Quarter } from '../types';

type Confirm = 'seed' | 'reset' | 'program' | null;
type Toast = { message: string; color: 'success' | 'danger' } | null;
type ImportOk = Extract<ParsedBackup, { ok: true }>;

const DAY_MS = 86_400_000;

function quarterProgress(q: Quarter, today: string): number {
  if (today < q.start) return 0;
  if (today > q.end) return 1;
  const start = parseDayKey(q.start).getTime();
  const end = parseDayKey(q.end).getTime() + DAY_MS;
  return (parseDayKey(today).getTime() + DAY_MS / 2 - start) / (end - start);
}

const CONFIRM_TEXT: Record<Exclude<Confirm, null>, { header: string; message: string; action: string }> = {
  seed: {
    header: 'Charger les données de test ?',
    message:
      'Tes données actuelles seront remplacées par 4 semaines de sessions fictives. Exporte une sauvegarde avant si besoin.',
    action: 'Charger',
  },
  program: {
    header: 'Restaurer le programme par défaut ?',
    message:
      'Périodes et projets reviennent à la version d’origine (avancement remis à zéro). Les sessions sont conservées, mais celles liées à un projet que tu as ajouté seront détachées.',
    action: 'Restaurer',
  },
  reset: {
    header: 'Réinitialiser toutes les données ?',
    message: 'Sessions, programme et chrono seront effacés définitivement. Exporte une sauvegarde avant si besoin.',
    action: 'Tout effacer',
  },
};

const Roadmap: React.FC = () => {
  const { data, dispatch } = useStore();
  const now = useNow(true, 60_000);
  const today = todayKey(now);
  const { title, quarters, projects } = data.program;
  const [editing, setEditing] = useState<ProjectId | null>(null);
  const [editingQuarter, setEditingQuarter] = useState<QuarterTarget>(null);
  const [renaming, setRenaming] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [pendingImport, setPendingImport] = useState<ImportOk | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const ok = (message: string) => setToast({ message, color: 'success' });
  const fail = (message: string) => setToast({ message, color: 'danger' });

  const byProject = useMemo(() => totalsByProject(data.sessions), [data.sessions]);
  const programStart = quarters[0]?.start ?? null;
  const programEnd = quarters.reduce<string | null>((acc, q) => (acc === null || q.end > acc ? q.end : acc), null);
  const totalSec = data.sessions.reduce((a, s) => a + s.durationSec, 0);
  const avgProgress = projects.length ? Math.round(projects.reduce((a, p) => a + p.progress, 0) / projects.length) : 0;
  const doneCount = projects.filter((p) => p.status === 'done').length;

  const timeline = useMemo(() => {
    if (!programStart || !programEnd) return null;
    const t0 = parseDayKey(programStart).getTime();
    const span = parseDayKey(programEnd).getTime() + DAY_MS - t0;
    const at = (key: string) => (parseDayKey(key).getTime() - t0) / span;
    return { at, today: at(today) };
  }, [programStart, programEnd, today]);

  let programLine = 'Ajoute une période pour planifier ton programme.';
  if (programStart && programEnd) {
    const daysToStart = Math.round((parseDayKey(programStart).getTime() - parseDayKey(today).getTime()) / DAY_MS);
    programLine =
      today < programStart
        ? `Démarrage dans ${daysToStart} jour${daysToStart > 1 ? 's' : ''} — prépare le terrain.`
        : today > programEnd
          ? 'Programme terminé.'
          : `En cours : ${currentQuarter(quarters, today)?.label || 'entre deux périodes'}`;
  }

  const addProject = () => {
    const id = newId();
    dispatch({
      type: 'project/add',
      project: { id, name: 'Nouveau projet', stack: [], status: 'upcoming', progress: 0 },
    });
    setEditing(id);
  };

  const onExport = async () => {
    try {
      const result = await exportBackup(data);
      if (result !== 'cancelled') ok('Sauvegarde exportée.');
    } catch (err) {
      console.error('[backup] export', err);
      fail("Impossible d'exporter la sauvegarde.");
    }
  };

  const onFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permet de re-sélectionner le même fichier
    if (!file) return;
    try {
      const parsed = parseBackup(await file.text());
      if (parsed.ok) setPendingImport(parsed);
      else fail(parsed.error);
    } catch {
      fail('Lecture du fichier impossible.');
    }
  };

  return (
    <IonPage>
      <IonContent>
        <div className="page">
          <TopBar>
            <RoundButton icon={addOutline} label="Ajouter un projet" onClick={addProject} />
          </TopBar>
          <header className="page-head">
            <div className="title-row">
              <h1 className="display-title xl">{title}</h1>
              <IonButton fill="clear" size="small" aria-label="Renommer le programme" onClick={() => setRenaming(true)}>
                <IonIcon slot="icon-only" icon={createOutline} />
              </IonButton>
            </div>
            <p className="muted">{programLine}</p>
          </header>

          {/* Frise : une graduation par période, aiguille rouge sur aujourd'hui */}
          {timeline && (
            <div className="timeline" aria-label="Frise du programme">
              <div className="timeline-track">
                {quarters.map((q) => (
                  <span
                    key={q.id}
                    className={`timeline-tick${currentQuarter(quarters, today)?.id === q.id ? ' is-current' : ''}`}
                    style={{ left: `${timeline.at(q.start) * 100}%` }}
                  >
                    {q.label}
                  </span>
                ))}
                {timeline.today >= 0 && timeline.today <= 1 && (
                  <span className="timeline-needle" style={{ left: `${timeline.today * 100}%` }} />
                )}
              </div>
            </div>
          )}

          <div className="kpis">
            <div>
              <span className="mono big">{formatHoursDecimal(totalSec)}</span>
              <span className="muted small">temps total</span>
            </div>
            <div>
              <span className="mono big">{avgProgress} %</span>
              <span className="muted small">portfolio moyen</span>
            </div>
            <div>
              <span className="mono big">
                {doneCount}/{projects.length}
              </span>
              <span className="muted small">terminés</span>
            </div>
          </div>

          <div className="section-head">
            <h2 className="display-title">Périodes</h2>
            <RoundButton icon={addOutline} label="Ajouter une période" onClick={() => setEditingQuarter('new')} />
          </div>
          {quarters.length === 0 && <p className="empty">Aucune période définie.</p>}
          <div className="grid">
            {quarters.map((q) => {
              const progress = quarterProgress(q, today);
              const state = progress >= 1 ? 'done' : progress > 0 ? 'in_progress' : 'upcoming';
              return (
                <button
                  key={q.id}
                  type="button"
                  className={`card quarter${state === 'in_progress' ? ' is-current' : ''}`}
                  onClick={() => setEditingQuarter(q)}
                >
                  <div className="card-head">
                    <span className="quarter-id mono">{q.label}</span>
                    <ProjectStatusBadge status={state} />
                  </div>
                  <h3>{q.title}</h3>
                  <p className="muted small">{formatPeriod(q.start, q.end)}</p>
                  <Bar value={progress} tone="muted" height={4} label={`Avancement calendaire ${q.label}`} />
                  <p className="small quarter-time">
                    <span className="mono">{formatDuration(quarterTotalSec(data.sessions, q))}</span> enregistrées
                  </p>
                </button>
              );
            })}
          </div>

          <div className="section-head">
            <h2 className="display-title">
              Projets <span className="muted">{projects.length}</span>
            </h2>
            <RoundButton icon={addOutline} label="Ajouter un projet" onClick={addProject} />
          </div>
          {projects.length === 0 && <p className="empty">Aucun projet. Ajoute ton premier projet portfolio.</p>}
          <div className="projects">
            {projects.map((p, i) => {
              const t = byProject.get(p.id);
              return (
                <button key={p.id} type="button" className="card project" onClick={() => setEditing(p.id)}>
                  <div className="card-head">
                    <span className="project-name">
                      <span className="mono muted">{String(i + 1).padStart(2, '0')}</span> {p.name}
                    </span>
                    <ProjectStatusBadge status={p.status} />
                  </div>
                  <div className="chips">
                    {p.stack.map((s) => (
                      <span key={s} className="chip">
                        {s}
                      </span>
                    ))}
                  </div>
                  <Bar
                    value={p.progress / 100}
                    tone={p.status === 'done' ? 'success' : 'ink'}
                    height={6}
                    label={`Avancement ${p.name}`}
                  />
                  <div className="project-foot small">
                    <span className="mono">{p.progress} %</span>
                    <span className="muted">
                      <span className="mono">{formatDuration(t?.sec ?? 0)}</span> · {t?.count ?? 0} session
                      {(t?.count ?? 0) > 1 ? 's' : ''}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="hint">
            Touche une période ou un projet pour le modifier (nom, dates, stack, statut, ordre) ou le supprimer.
          </p>

          <h2 className="display-title section-gap">Données</h2>
          <section className="card utilities">
            <p className="muted small">
              {data.sessions.length} sessions stockées localement sur cet appareil (hors-ligne). Exporte une sauvegarde
              puis importe-la sur ton autre appareil pour retrouver sessions, programme et réglages.
            </p>
            <IonButton expand="block" onClick={() => void onExport()}>
              <IonIcon slot="start" icon={cloudDownloadOutline} />
              Exporter une sauvegarde
            </IonButton>
            <IonButton expand="block" fill="outline" onClick={() => fileInput.current?.click()}>
              <IonIcon slot="start" icon={cloudUploadOutline} />
              Importer une sauvegarde
            </IonButton>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => void onFilePicked(e)}
            />
            <IonButton expand="block" fill="outline" onClick={() => setConfirm('seed')}>
              <IonIcon slot="start" icon={flaskOutline} />
              Charger données de test
            </IonButton>
            <IonButton expand="block" fill="clear" onClick={() => setConfirm('program')}>
              <IonIcon slot="start" icon={refreshOutline} />
              Restaurer le programme par défaut
            </IonButton>
            <IonButton expand="block" fill="clear" color="danger" onClick={() => setConfirm('reset')}>
              <IonIcon slot="start" icon={trashOutline} />
              Réinitialiser les données
            </IonButton>
          </section>
        </div>

        <ProjectEditor
          projectId={editing}
          totalSec={editing ? (byProject.get(editing)?.sec ?? 0) : 0}
          sessionCount={editing ? (byProject.get(editing)?.count ?? 0) : 0}
          onDismiss={() => setEditing(null)}
        />
        <QuarterEditor target={editingQuarter} onDismiss={() => setEditingQuarter(null)} />

        <IonAlert
          isOpen={renaming}
          header="Nom du programme"
          inputs={[{ name: 'title', type: 'text', value: title, placeholder: 'Roadmap 2027' }]}
          buttons={[
            { text: 'Annuler', role: 'cancel' },
            {
              text: 'Enregistrer',
              handler: (values: { title?: string }) => {
                const next = values.title?.trim();
                if (next) dispatch({ type: 'program/rename', title: next });
              },
            },
          ]}
          onDidDismiss={() => setRenaming(false)}
        />

        <IonAlert
          isOpen={pendingImport !== null}
          header="Importer cette sauvegarde ?"
          message={
            pendingImport
              ? `${pendingImport.summary.sessions} sessions, ${pendingImport.summary.projects} projets, ${pendingImport.summary.quarters} périodes` +
                (pendingImport.summary.exportedAt
                  ? ` — exportée le ${new Date(pendingImport.summary.exportedAt).toLocaleString('fr-FR')}`
                  : '') +
                `. Les ${data.sessions.length} sessions actuelles de cet appareil seront remplacées.`
              : ''
          }
          buttons={[
            { text: 'Annuler', role: 'cancel' },
            {
              text: 'Importer',
              role: 'destructive',
              handler: () => {
                if (!pendingImport) return;
                dispatch({ type: 'data/replace', data: mergeImportedData(data, pendingImport.data) });
                ok('Sauvegarde importée.');
              },
            },
          ]}
          onDidDismiss={() => setPendingImport(null)}
        />

        <IonAlert
          isOpen={confirm !== null}
          header={confirm ? CONFIRM_TEXT[confirm].header : ''}
          message={confirm ? CONFIRM_TEXT[confirm].message : ''}
          buttons={[
            { text: 'Annuler', role: 'cancel' },
            {
              text: confirm ? CONFIRM_TEXT[confirm].action : '',
              role: confirm === 'seed' ? undefined : 'destructive',
              handler: () => {
                if (confirm === 'seed') {
                  dispatch({ type: 'data/replace', data: buildSeedData() });
                  ok('Données de test chargées.');
                } else if (confirm === 'program') {
                  // parseAppData détache les sessions des projets qui n'existent plus.
                  dispatch({ type: 'data/replace', data: parseAppData({ ...data, program: createDefaultProgram() }) });
                  ok('Programme par défaut restauré.');
                } else {
                  dispatch({ type: 'data/replace', data: createEmptyData() });
                  ok('Données réinitialisées.');
                }
              },
            },
          ]}
          onDidDismiss={() => setConfirm(null)}
        />
        <IonToast
          isOpen={toast !== null}
          message={toast?.message ?? ''}
          color={toast?.color ?? 'success'}
          duration={2500}
          onDidDismiss={() => setToast(null)}
        />
      </IonContent>
    </IonPage>
  );
};

export default Roadmap;
