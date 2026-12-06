import { IonApp, IonIcon, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs, setupIonicReact } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { mapOutline, statsChartOutline, timerOutline } from 'ionicons/icons';
import { useCallback, useState } from 'react';
import { Navigate, Route } from 'react-router-dom';

import LiquidIndicator from './components/LiquidIndicator';
import NotificationCenter from './components/NotificationCenter';
import { MiniTimerProvider } from './mini/MiniTimerProvider';
import Roadmap from './pages/Roadmap';
import Today from './pages/Today';
import Week from './pages/Week';
import { AppStoreProvider } from './state/AppStore';

/* CSS indispensable d'Ionic (on n'importe que le nécessaire pour rester léger). */
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';

/* Police grotesque embarquée (fonctionne hors-ligne). */
import '@fontsource-variable/space-grotesk';

import './theme/variables.css';
import './theme/app.css';

setupIonicReact({
  mode: 'md',
  // Transitions sobres : moins de travail GPU sur une machine ancienne.
  animated: !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
});

const TAB_PATHS = ['/today', '/week', '/roadmap'];

const App: React.FC = () => {
  const [tabBar, setTabBar] = useState<HTMLElement | null>(null);
  // Le ref d'IonTabBar donne l'instance React, pas l'élément : on va chercher ce dernier.
  const bindTabBar = useCallback((inst: unknown) => {
    setTabBar(inst ? document.querySelector<HTMLElement>('ion-tab-bar.pill-tabs') : null);
  }, []);
  return (
    <IonApp>
      <AppStoreProvider>
        <NotificationCenter>
          <MiniTimerProvider>
            <IonReactRouter>
              <IonTabs>
                <IonRouterOutlet>
                  <Route path="/today" element={<Today />} />
                  <Route path="/week" element={<Week />} />
                  <Route path="/roadmap" element={<Roadmap />} />
                  <Route path="/" element={<Navigate to="/today" replace />} />
                  <Route path="*" element={<Navigate to="/today" replace />} />
                </IonRouterOutlet>
                <IonTabBar slot="bottom" className="pill-tabs" ref={bindTabBar}>
                  <IonTabButton tab="today" href="/today" aria-label="Aujourd'hui">
                    <IonIcon aria-hidden="true" icon={timerOutline} />
                  </IonTabButton>
                  <IonTabButton tab="week" href="/week" aria-label="Semaine & Stats">
                    <IonIcon aria-hidden="true" icon={statsChartOutline} />
                  </IonTabButton>
                  <IonTabButton tab="roadmap" href="/roadmap" aria-label="Roadmap">
                    <IonIcon aria-hidden="true" icon={mapOutline} />
                  </IonTabButton>
                </IonTabBar>
              </IonTabs>
              <LiquidIndicator paths={TAB_PATHS} target={tabBar} />
            </IonReactRouter>
          </MiniTimerProvider>
        </NotificationCenter>
      </AppStoreProvider>
    </IonApp>
  );
};

export default App;
