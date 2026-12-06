import {
  IonAlert,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonLabel,
  IonList,
  IonNote,
} from '@ionic/react';
import { useState } from 'react';

import { CATEGORY_BY_ID } from '../data/program';
import { formatDuration } from '../lib/time';
import { useStore } from '../state/AppStore';
import type { Session } from '../types';

import { SourceBadge } from './Badges';

interface Props {
  sessions: Session[];
  onEdit: (session: Session) => void;
  emptyText?: string;
  showHint?: boolean;
}

const SessionList: React.FC<Props> = ({
  sessions,
  onEdit,
  emptyText = 'Aucune session enregistrée.',
  showHint = true,
}) => {
  const { data, dispatch } = useStore();
  const [toDelete, setToDelete] = useState<Session | null>(null);

  if (sessions.length === 0) return <p className="empty">{emptyText}</p>;
  const projectName = new Map(data.program.projects.map((p) => [p.id, p.name]));

  return (
    <>
      <IonList inset className="session-list">
        {sessions.map((s) => (
          <IonItemSliding key={s.id}>
            <IonItem button detail={false} lines="none" className="row-item" onClick={() => onEdit(s)}>
              <IonLabel>
                <div className="row-main">
                  <div className="row-left">
                    <span className="row-eyebrow">
                      {s.startTime} · {CATEGORY_BY_ID[s.categoryId].kind === 'THEORY' ? 'Théorie' : 'Pratique'}
                    </span>
                    <span className="row-title">{CATEGORY_BY_ID[s.categoryId].label}</span>
                  </div>
                  <span className="row-value mono">{formatDuration(s.durationSec)}</span>
                </div>
                <div className="session-meta">
                  <SourceBadge session={s} />
                  {s.projectId && projectName.has(s.projectId) && (
                    <span className="badge badge-project">{projectName.get(s.projectId)}</span>
                  )}
                </div>
                {s.label && <p className="session-label">{s.label}</p>}
                {s.note && <p className="session-note">→ {s.note}</p>}
              </IonLabel>
            </IonItem>
            <IonItemOptions side="end">
              <IonItemOption onClick={() => onEdit(s)}>Modifier</IonItemOption>
              <IonItemOption color="danger" onClick={() => setToDelete(s)}>
                Supprimer
              </IonItemOption>
            </IonItemOptions>
          </IonItemSliding>
        ))}
      </IonList>
      {showHint && (
        <IonNote className="hint">
          Astuce : touche une session pour la modifier, glisse vers la gauche pour supprimer.
        </IonNote>
      )}
      <IonAlert
        isOpen={toDelete !== null}
        header="Supprimer cette session ?"
        message={
          toDelete ? `${formatDuration(toDelete.durationSec)} · ${CATEGORY_BY_ID[toDelete.categoryId].label}` : ''
        }
        buttons={[
          { text: 'Annuler', role: 'cancel' },
          {
            text: 'Supprimer',
            role: 'destructive',
            handler: () => {
              if (toDelete) dispatch({ type: 'session/delete', id: toDelete.id });
            },
          },
        ]}
        onDidDismiss={() => setToDelete(null)}
      />
    </>
  );
};

export default SessionList;
