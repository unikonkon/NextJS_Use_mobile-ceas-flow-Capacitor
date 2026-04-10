import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.payflow.app',
  appName: 'Pay Flow',
  webDir: 'out',
  server: {
    // ใช้ไฟล์ static จาก device โดยตรง (Mode 1)
    androidScheme: 'https',
  },
};

export default config;
