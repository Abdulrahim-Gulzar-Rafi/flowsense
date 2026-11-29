import type { CapacitorConfig } from '@capacitor/cli';

// Turns the web app (built into dist/) into an Android app.
// appId is the app's permanent identity on the Play Store: it cannot change after the first upload.
const config: CapacitorConfig = {
  appId: 'com.flowsense.traffic',
  appName: 'FlowSense',
  webDir: 'dist',
  backgroundColor: '#090d14',
  // OpenStreetMap asks apps that load its map tiles to identify themselves.
  appendUserAgent: 'FlowSense/1.0 (school traffic demo)',
  android: {
    allowMixedContent: false,
  },
};

export default config;
