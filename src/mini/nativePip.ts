import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/** Pont vers le plugin natif Android `MiniPip` (android/app/.../MiniPipPlugin.java). */
export interface MiniPipPlugin {
  isSupported(): Promise<{ supported: boolean }>;
  /** autoEnter : passer en fenêtre flottante en quittant l'app. */
  setState(options: { autoEnter: boolean; status: 'running' | 'paused' | 'idle' }): Promise<void>;
  enter(): Promise<{ entered: boolean }>;
  addListener(event: 'pipModeChanged', fn: (e: { inPip: boolean }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'action', fn: (e: { action: 'pause' | 'resume' }) => void): Promise<PluginListenerHandle>;
}

export const MiniPip = registerPlugin<MiniPipPlugin>('MiniPip');
