import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.hisab",
  appName: "হিসাব-Hisab",
  // The live Next.js app is loaded remotely. The local files are only used for
  // the launch screen and the offline fallback.
  webDir: "capacitor/www",
  server: {
    url: "https://hisab-psi-seven.vercel.app",
    cleartext: false,
    errorPath: "offline.html",
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
