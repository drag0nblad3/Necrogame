import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.underhivedominion.game',
  appName: 'Underhive Dominion',
  webDir: 'dist',
  backgroundColor: '#0e1114',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0e1114',
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
