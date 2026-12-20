import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ConfirmProvider } from "./components/ConfirmProvider";
import "./index.css";

async function boot() {
  if (import.meta.env.VITE_E2E) {
    const { installE2eBackend } = await import("../e2e/installBackend.js");
    installE2eBackend();
  }

  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <ConfirmProvider>
        <App />
      </ConfirmProvider>
    </React.StrictMode>
  );
}

boot();
