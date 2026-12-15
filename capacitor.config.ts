import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'hu.sajat.receptapp',
  appName: 'Konyhafőnök',
  webDir: 'dist',
  android: { backgroundColor: '#FAF7F0' },
  // világos háttér → sötét ikonok az állapotsoron, a telefon sötét módjában is
  plugins: {
    SystemBars: { style: 'LIGHT' },
    // a fetch-et nem foltozza; a receptoldalt a platform/web.ts natívan kéri le
    CapacitorHttp: { enabled: false },
  },
};

export default config;
