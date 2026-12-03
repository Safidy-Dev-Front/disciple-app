import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonModal,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { trashOutline } from 'ionicons/icons';
import { useRef, useState } from 'react';

import { newId } from '../lib/id';
import { addDays, isValidDayKey, todayKey } from '../lib/time';
import { useStore } from '../state/AppStore';
import type { Quarter } from '../types';

/** `null` = fermé, `'new'` = création, sinon la période à modifier. */
export type QuarterTarget = Quarter | 'new' | null;

interface Props {
  target: QuarterTarget;
  onDismiss: () => void;
}

function draftFor(target: Quarter | 'new', quarters: Quarter[]): Quarter {
  if (target !== 'new') return target;
  // Nouvelle période : enchaîne après la dernière (3 mois), ou démarre aujourd'hui.
  const last = quarters[quarters.length - 1];
  const start = last ? addDays(last.end, 1) : todayKey();
  // Fin = veille du 1er jour du 3e mois suivant (ex. 2027-01-xx → 2027-03-31).
  const [y, m] = start.split('-').map(Number);
  const firstAfter = `${y + Math.floor((m + 2) / 12)}-${String(((m + 2) % 12) + 1).padStart(2, '0')}-01`;
  const end = addDays(firstAfter, -1);
  return { id: newId(), label: `P${quarters.length + 1}`, title: '', start, end };
}

const QuarterForm: React.FC<{ initial: Quarter; isNew: boolean; onClose: () => void }> = ({
  initial,
  isNew,
  onClose,
}) => {
  const { dispatch } = useStore();
  const [q, setQ] = useState<Quarter>(initial);
  const set = (patch: Partial<Quarter>) => setQ((prev) => ({ ...prev, ...patch }));

  const error = !q.title.trim()
    ? 'Donne un titre à la période.'
    : !isValidDayKey(q.start) || !isValidDayKey(q.end)
      ? 'Dates invalides.'
      : q.start > q.end
        ? 'La date de fin doit être après la date de début.'
        : null;

  return (
    <>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>Annuler</IonButton>
          </IonButtons>
          <IonTitle>{isNew ? 'Nouvelle période' : 'Modifier la période'}</IonTitle>
          <IonButtons slot="end">
            <IonButton
              strong
              disabled={error !== null}
              onClick={() => {
                dispatch({
                  type: 'quarter/upsert',
                  quarter: { ...q, label: q.label.trim(), title: q.title.trim() },
                });
                onClose();
              }}
            >
              Enregistrer
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonInput
          label="Code court"
          labelPlacement="stacked"
          fill="outline"
          value={q.label}
          maxlength={8}
          placeholder="Q1"
          onIonInput={(e) => set({ label: String(e.detail.value ?? '') })}
        />
        <IonInput
          className="field-gap"
          label="Titre / thème"
          labelPlacement="stacked"
          fill="outline"
          value={q.title}
          placeholder="Advanced Motion & Creative UI"
          onIonInput={(e) => set({ title: String(e.detail.value ?? '') })}
        />
        <div className="field-row field-gap">
          <IonInput
            label="Début"
            labelPlacement="stacked"
            fill="outline"
            type="date"
            value={q.start}
            onIonInput={(e) => set({ start: String(e.detail.value ?? '') })}
          />
          <IonInput
            label="Fin"
            labelPlacement="stacked"
            fill="outline"
            type="date"
            value={q.end}
            onIonInput={(e) => set({ end: String(e.detail.value ?? '') })}
          />
        </div>
        {error && (
          <IonText color="medium">
            <p className="small">{error}</p>
          </IonText>
        )}
        {!isNew && (
          <IonButton
            className="field-gap"
            expand="block"
            fill="clear"
            color="danger"
            onClick={() => {
              dispatch({ type: 'quarter/delete', id: q.id });
              onClose();
            }}
          >
            <IonIcon slot="start" icon={trashOutline} />
            Supprimer la période
          </IonButton>
        )}
        <p className="hint">Les sessions ne sont jamais supprimées : elles sont comptées selon leur date.</p>
      </IonContent>
    </>
  );
};

const QuarterEditor: React.FC<Props> = ({ target, onDismiss }) => {
  const modal = useRef<HTMLIonModalElement>(null);
  const { data } = useStore();
  const close = () => void modal.current?.dismiss();

  return (
    <IonModal ref={modal} isOpen={target !== null} onDidDismiss={onDismiss}>
      {target !== null && (
        <QuarterForm
          // Remonte le formulaire (état local neuf) à chaque ouverture.
          key={target === 'new' ? 'new' : target.id}
          initial={draftFor(target, data.program.quarters)}
          isNew={target === 'new'}
          onClose={close}
        />
      )}
    </IonModal>
  );
};

export default QuarterEditor;
