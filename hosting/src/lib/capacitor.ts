import { Capacitor } from "@capacitor/core";

export const isNative = (): boolean => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

export const apiBase = (): string => {
  const env = (import.meta as any).env?.VITE_API_BASE as string | undefined;
  if (env) return env.replace(/\/$/, "");
  if (isNative()) return "https://chopvela.com.ng";
  return window.location.origin;
};
