import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'dev.creative.discipline2027',
  appName: 'Discipline 2027',
  webDir: 'dist',
  backgroundColor: '#e8e8e8',
  plugins: {
    SystemBars: {
      // Thème clair : icônes sombres dans les barres système.
      style: 'LIGHT',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
