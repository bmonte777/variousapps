import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.flightgenerator',
  appName: 'Flight Generator',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0E1621',
  },
  plugins: {
    // Database refresh goes through CapacitorHttp explicitly (lib/platform.ts).
    CapacitorHttp: { enabled: false },
  },
};

export default config;
