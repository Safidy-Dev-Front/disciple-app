import {
  IonAlert,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonLabel,
  IonModal,
  IonRange,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { arrowDownOutline, arrowUpOutline, trashOutline } from 'ionicons/icons';
import { useRef, useState } from 'react';

import { PROJECT_STATUS_LABEL } from '../data/program';
import { formatDuration } from '../lib/time';
import { useStore } from '../state/AppStore';
import type { ProjectId, ProjectStatus } from '../types';

interface Props {
  projectId: ProjectId | null;
  totalSec: number;
  sessionCount: number;
  onDismiss: () => void;
}

const STATUSES: ProjectStatus[] = ['upcoming', 'in_progress', 'done'];

const parseStack = (v: string): string[] =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const ProjectEditor: React.FC<Props> = ({ projectId, totalSec, sessionCount, onDismiss }) => {
  const modal = useRef<HTMLIonModalElement>(null);
  const { data, dispatch } = useStore();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { projects } = data.program;
  const index = projects.findIndex((p) => p.id === projectId);
  const project = index >= 0 ? projects[index] : null;

  return (
    <IonModal
      ref={modal}
      isOpen={projectId !== null}
      onDidDismiss={onDismiss}
      initialBreakpoint={0.85}
      breakpoints={[0, 0.85, 1]}
    >
      {project && (
        <>
          <IonHeader>
            <IonToolbar>
              <IonTitle>
                {index + 1}. {project.name || 'Projet sans nom'}
              </IonTitle>
              <IonButtons slot="end">
                <IonButton onClick={() => modal.current?.dismiss()}>Fermer</IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <p className="muted">{formatDuration(totalSec)} enregistrées</p>

            <IonInput
              label="Nom du projet"
              labelPlacement="stacked"
              fill="outline"
              value={project.name}
              placeholder="Ex. Liquid Memories"
              onIonInput={(e) =>
                dispatch({ type: 'project/update', id: project.id, patch: { name: String(e.detail.value ?? '') } })
              }
            />
            <IonInput
              className="field-gap"
              label="Stack (séparée par des virgules)"
              labelPlacement="stacked"
              fill="outline"
              // Clé : on ne réinjecte pas la valeur normalisée pendant la frappe.
              key={`stack-${project.id}`}
              value={project.stack.join(', ')}
              placeholder="GLSL, WebGL, GSAP"
              onIonChange={(e) =>
                dispatch({
                  type: 'project/update',
                  id: project.id,
                  patch: { stack: parseStack(String(e.detail.value ?? '')) },
                })
              }
            />

            <h3 className="field-title">Statut</h3>
            <IonSegment
              value={project.status}
              onIonChange={(e) => {
                const status = STATUSES.find((s) => s === e.detail.value);
                if (!status) return;
                dispatch({
                  type: 'project/update',
                  id: project.id,
                  patch: status === 'done' ? { status, progress: 100 } : { status },
                });
              }}
            >
              {STATUSES.map((s) => (
                <IonSegmentButton key={s} value={s}>
                  <IonLabel>{PROJECT_STATUS_LABEL[s]}</IonLabel>
                </IonSegmentButton>
              ))}
            </IonSegment>
            <h3 className="field-title">
              Avancement <span className="mono">{project.progress} %</span>
            </h3>
            <IonRange
              aria-label="Avancement"
              min={0}
              max={100}
              step={5}
              snaps
              value={project.progress}
              onIonChange={(e) => {
                const progress = typeof e.detail.value === 'number' ? e.detail.value : project.progress;
                dispatch({
                  type: 'project/update',
                  id: project.id,
                  patch: {
                    progress,
                    // Passage automatique de statut cohérent avec l'avancement.
                    status:
                      progress === 100
                        ? 'done'
                        : progress > 0 && project.status !== 'in_progress'
                          ? 'in_progress'
                          : project.status,
                  },
                });
              }}
            />

            <h3 className="field-title">Ordre</h3>
            <div className="editor-actions">
              <IonButton
                fill="outline"
                size="small"
                disabled={index === 0}
                onClick={() => dispatch({ type: 'project/move', id: project.id, delta: -1 })}
              >
                <IonIcon slot="start" icon={arrowUpOutline} />
                Monter
              </IonButton>
              <IonButton
                fill="outline"
                size="small"
                disabled={index === projects.length - 1}
                onClick={() => dispatch({ type: 'project/move', id: project.id, delta: 1 })}
              >
                <IonIcon slot="start" icon={arrowDownOutline} />
                Descendre
              </IonButton>
            </div>

            <IonButton
              className="field-gap"
              expand="block"
              fill="clear"
              color="danger"
              onClick={() => setConfirmDelete(true)}
            >
              <IonIcon slot="start" icon={trashOutline} />
              Supprimer le projet
            </IonButton>
          </IonContent>

          <IonAlert
            isOpen={confirmDelete}
            header={`Supprimer « ${project.name || 'Projet sans nom'} » ?`}
            message={
              sessionCount > 0
                ? `Les ${sessionCount} session${sessionCount > 1 ? 's' : ''} liée${sessionCount > 1 ? 's' : ''} sont conservée${sessionCount > 1 ? 's' : ''}, mais ne seront plus rattachées à un projet.`
                : 'Aucune session n’est liée à ce projet.'
            }
            buttons={[
              { text: 'Annuler', role: 'cancel' },
              {
                text: 'Supprimer',
                role: 'destructive',
                handler: () => {
                  dispatch({ type: 'project/delete', id: project.id });
                  void modal.current?.dismiss();
                },
              },
            ]}
            onDidDismiss={() => setConfirmDelete(false)}
          />
        </>
      )}
    </IonModal>
  );
};

export default ProjectEditor;
