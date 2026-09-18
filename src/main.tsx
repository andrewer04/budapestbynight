import { t } from "./lib/i18n";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ErrorState } from "./components/ui";
import { AuthProvider } from "./context/AuthContext";
import { ChronicleProvider } from "./context/ChronicleContext";
import { Localization } from "./lib/i18n";
import { queryClient } from "./lib/queryClient";
import { supabaseConfigurationError } from "./lib/supabase";
import "./styles.css";

const router = createBrowserRouter([{ path: "*", element: <App /> }]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      {supabaseConfigurationError ? <main><ErrorState
        title={t("The portal is not configured")}
        message={t("The deployment is missing valid public connection settings. Ask the site administrator to check the Vercel environment variables.")}
      /></main> : <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ChronicleProvider>
            <RouterProvider router={router} />
            <Localization />
          </ChronicleProvider>
        </AuthProvider>
      </QueryClientProvider>}
    </ErrorBoundary>
  </StrictMode>,
);
