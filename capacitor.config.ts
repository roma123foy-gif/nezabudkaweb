import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "ru.nezabudka.app",
  appName: "НеЗабудка",
  webDir: "out",
  backgroundColor: "#FAF7F2",
  android: { allowMixedContent: false },
  ios: { contentInset: "always" },
};

export default config;
