import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
/* part23 Stage D §7.2 — the canvas pairs IBM Plex Sans (UI) with
   JetBrains Mono (molecular strings); bundled locally via @fontsource
   (both OFL) so the offline Tauri window never fetches a remote font
   and the CSP's font-src 'self' stays truthful. */
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@/styles/globals.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("the #root element is missing from index.html");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
