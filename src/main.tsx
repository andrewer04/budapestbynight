import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthProvider } from "./context/AuthContext";
import { ChronicleProvider } from "./context/ChronicleContext";
import { Localization } from "./lib/i18n";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <ChronicleProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
          <Localization />
        </ChronicleProvider>
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
