import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "ng.com.chopvela.app",
  appName: "ChopVela",
  webDir: "dist",
  server: {
    androidScheme: "https",
    // Allow the app to reach the production API
    allowNavigation: ["chopvela.com.ng", "*.paystack.co", "*.paystack.com"],
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    Browser: {
      // Paystack checkout opens in a Custom Tab / SFSafariViewController
    },
  },
};

export default config;
