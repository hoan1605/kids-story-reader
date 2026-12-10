import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'vn.benghetho.app',
  appName: 'Bé Nghe Thơ & Kể Chuyện',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#fffbeb',
      showSpinner: false
    }
  }
};

export default config;
