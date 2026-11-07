import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.cruiseprevis',
  appName: 'Cruise Pre-Vis',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0E1418',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
  },
};

export default config;
