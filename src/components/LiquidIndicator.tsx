import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';

interface Props {
  /** Chemins des onglets, dans l'ordre d'affichage. */
  paths: string[];
  /** La barre d'onglets : IonTabBar ignore les enfants qui ne sont pas des onglets,
   *  la goutte y est donc insérée par portail. */
  target: HTMLElement | null;
}

/**
 * Goutte « liquid glass » qui glisse sous l'onglet actif. Le bord avant part en
 * premier, le bord arrière suit avec un léger retard : la goutte s'étire puis se
 * rétracte. Une petite déformation (écrasement / rebond) complète l'effet.
 */
const LiquidIndicator: React.FC<Props> = ({ paths, target }) => {
  const { pathname } = useLocation();
  const found = paths.findIndex((p) => pathname.startsWith(p));
  const index = found < 0 ? 0 : found;

  // Ajustement d'état pendant le rendu (motif React recommandé) : on retient le
  // sens du dernier déplacement et un compteur qui relance l'animation.
  const [move, setMove] = useState({ index, dir: 0, count: 0 });
  if (move.index !== index) {
    setMove({ index, dir: Math.sign(index - move.index), count: move.count + 1 });
  }
  const { dir, count } = move;

  const lead = '0.32s cubic-bezier(0.3, 1.4, 0.5, 1)';
  const tail = '0.42s cubic-bezier(0.3, 1.25, 0.5, 1) 0.09s';
  // Vers la droite : le bord droit mène ; vers la gauche : le bord gauche mène.
  const transition = dir < 0 ? `left ${lead}, right ${tail}` : `right ${lead}, left ${tail}`;

  if (!target) return null;
  return createPortal(
    <span
      aria-hidden="true"
      className={`liquid-indicator${count === 0 ? '' : count % 2 ? ' morph-a' : ' morph-b'}`}
      style={
        {
          '--i': index,
          '--n': paths.length,
          transition,
        } as React.CSSProperties
      }
    />,
    target,
  );
};

export default LiquidIndicator;
