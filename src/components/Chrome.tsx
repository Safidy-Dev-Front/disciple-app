import { IonIcon } from '@ionic/react';
import { timeOutline } from 'ionicons/icons';

/** Barre du haut : pastille-logo noire à gauche, action libre à droite. */
export const TopBar: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div className="topbar">
    <span className="logo-dot" aria-hidden="true">
      <IonIcon icon={timeOutline} />
    </span>
    <div className="topbar-end">{children}</div>
  </div>
);

interface PillOption<T extends string> {
  value: T;
  label: string;
}

interface PillSwitchProps<T extends string> {
  value: T;
  options: [PillOption<T>, PillOption<T>];
  onChange: (value: T) => void;
  label: string;
}

/** Interrupteur deux positions façon « 12h | 24h ». */
export function PillSwitch<T extends string>({
  value,
  options,
  onChange,
  label,
}: PillSwitchProps<T>): React.JSX.Element {
  return (
    <div className="pill-switch" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'is-on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Bouton rond « + » (fond clair). */
export const RoundButton: React.FC<{ icon: string; label: string; onClick: () => void }> = ({
  icon,
  label,
  onClick,
}) => (
  <button type="button" className="round-btn" aria-label={label} title={label} onClick={onClick}>
    <IonIcon icon={icon} aria-hidden="true" />
  </button>
);
