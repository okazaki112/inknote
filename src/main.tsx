import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./i18n"; // Initialize i18n

// Surface console errors so they're visible when running in Tauri
window.onerror = (message, source, lineno, colno, error) => {
  console.error("[InkNote Error]", message, source, lineno, colno, error);
  return false;
};
window.onunhandledrejection = (event) => {
  console.error("[InkNote Unhandled Rejection]", event.reason);
};

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
