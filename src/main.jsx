import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ToastProvider } from "./components/ToastProvider.jsx";
import { SocketProvider } from "./realtime/SocketContext.jsx";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";

import { LanguageProvider } from "./context/LanguageContext.jsx";

// Register service worker for Web Push (permission is requested on user action elsewhere).
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
    mutations: {
      retry: 0,
    },
  },
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <LanguageProvider>
            <AuthProvider>
              <SocketProvider>
                <ErrorBoundary title="HealthBook UI crashed">
                  <App />
                </ErrorBoundary>
              </SocketProvider>
            </AuthProvider>
          </LanguageProvider>
        </ToastProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
);
