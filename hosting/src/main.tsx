import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import { RoleProvider } from "./context/RoleContext";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { AppProvider } from "./context/AppContext";
import { CurrencyProvider } from "./context/CurrencyContext";
import { SocketProvider } from "./context/SocketContext";
import { registerSW } from 'virtual:pwa-register';
import * as Sentry from '@sentry/react';
import { isNative } from './lib/capacitor';

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.1,
  });
}

// Register PWA service worker (not needed inside the Capacitor webview)
if (!isNative()) {
  registerSW({ immediate: true });
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <ToastProvider>
      <RoleProvider>
        <AuthProvider>
          <CurrencyProvider>
            <AppProvider>
              <SocketProvider>
                <BrowserRouter>
                  <App />
                </BrowserRouter>
              </SocketProvider>
            </AppProvider>
          </CurrencyProvider>
        </AuthProvider>
      </RoleProvider>
    </ToastProvider>
  </StrictMode>
);
