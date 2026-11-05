import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.dronelogbook',
  appName: 'Drone Logbook',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#161E22',
  },
  plugins: {
    // Native HTTP on Android: requests made through CapacitorHttp go out from Java,
    // so servers without CORS headers (the DJI keychain API) are never blocked.
    CapacitorHttp: { enabled: false },
  },
};

export default config;
