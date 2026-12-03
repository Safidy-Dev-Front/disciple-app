import { IonSelect, IonSelectOption } from '@ionic/react';

import { CATEGORIES } from '../data/program';
import { useStore } from '../state/AppStore';
import { isCategoryId } from '../storage/schema';
import type { CategoryId, ProjectId } from '../types';

const NO_PROJECT = 'none';

export const CategorySelect: React.FC<{ value: CategoryId; onChange: (v: CategoryId) => void }> = ({
  value,
  onChange,
}) => (
  <IonSelect
    label="Catégorie"
    labelPlacement="stacked"
    interface="popover"
    value={value}
    onIonChange={(e) => {
      if (isCategoryId(e.detail.value)) onChange(e.detail.value);
    }}
  >
    {CATEGORIES.map((c) => (
      <IonSelectOption key={c.id} value={c.id}>
        {c.label} · {c.kind === 'THEORY' ? 'Théorie' : 'Pratique'}
      </IonSelectOption>
    ))}
  </IonSelect>
);

export const ProjectSelect: React.FC<{ value: ProjectId | null; onChange: (v: ProjectId | null) => void }> = ({
  value,
  onChange,
}) => {
  const { projects } = useStore().data.program;
  return (
    <IonSelect
      label="Projet portfolio (optionnel)"
      labelPlacement="stacked"
      interface="popover"
      value={value ?? NO_PROJECT}
      onIonChange={(e) => {
        const id: unknown = e.detail.value;
        onChange(projects.some((p) => p.id === id) ? (id as ProjectId) : null);
      }}
    >
      <IonSelectOption value={NO_PROJECT}>Aucun projet</IonSelectOption>
      {projects.map((p, i) => (
        <IonSelectOption key={p.id} value={p.id}>
          {i + 1}. {p.name}
        </IonSelectOption>
      ))}
    </IonSelect>
  );
};
