import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.propblur',
  appName: 'Prop-Blur Calc',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#14171A',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
  },
};

export default config;
