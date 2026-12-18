import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import "./index.css";

/**
 * Starts the MSW browser service worker when `VITE_USE_MOCKS` is `"true"`,
 * allowing unhandled requests to pass through to the network.
 */
async function enableMocking() {
  if (import.meta.env.VITE_USE_MOCKS !== "true") {
    return;
  }

  const { worker } = await import("./mocks/browser.js");
  await worker.start({
    onUnhandledRequest: "bypass",
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

void enableMocking()
  .then(() => {
    const rootEl = document.getElementById("root");
    if (!rootEl) {
      throw new Error('Root element "#root" not found.');
    }

    createRoot(rootEl).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <App />
        </QueryClientProvider>
      </StrictMode>,
    );
  })
  .catch((error: unknown) => {
    console.error("Failed to bootstrap LuckyBenkyou:", error);
  });
