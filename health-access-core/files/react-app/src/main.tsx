import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./components/App";
import "./styles/global.css";
import { registerSW } from "virtual:pwa-register";
import { adoptHashLink } from "./lib/shareLink";

// Show a new version as soon as it is downloaded (fleet standard pwa-update).
// With registerType 'autoUpdate' this reloads the page once the new copy has
// taken over, so a deploy is visible on the first open instead of the second.
// It also asks for a newer version whenever the app comes back to the front,
// whenever its window is clicked back into, and every 10 minutes while open.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    let busy = false;
    const check = () => {
      // One request at a time, and no time limit between them: a check skipped
      // for being "too soon" leaves a new version unnoticed.
      if (!navigator.onLine || busy) return;
      busy = true;
      registration
        .update()
        .catch(() => {})
        .finally(() => {
          busy = false;
        });
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    // A window that stays on screen beside another one never changes
    // visibility, so also check when it is clicked back into.
    window.addEventListener('focus', check);
    window.setInterval(check, 10 * 60 * 1000);
  },
});

// A fleet-style "#/view/list/resource/<id>?q=..." link becomes the query form
// the app reads, before anything looks at the address.
adoptHashLink();

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Root element #root not found");

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
