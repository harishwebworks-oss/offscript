"use client";
import { useEffect, useState } from "react";

/**
 * Registers the service worker in production and offers a reload when a new version
 * is waiting, instead of swapping code under an open session.
 */
export function ServiceWorker() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let reg: ServiceWorkerRegistration | undefined;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).then((r) => {
      reg = r;
      if (r.waiting && navigator.serviceWorker.controller) setWaiting(r.waiting);
      r.addEventListener("updatefound", () => {
        const sw = r.installing;
        sw?.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw);
        });
      });
    });
    let reloading = false;
    const onChange = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    const interval = window.setInterval(() => reg?.update(), 60 * 60 * 1000);
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      window.clearInterval(interval);
    };
  }, []);

  if (!waiting) return null;
  return (
    <div role="status" className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-[var(--radius-md)] border border-rule-strong bg-raised px-4 py-2.5 text-sm shadow-[var(--shadow-pop)]">
      <span className="text-ink">A new version of OFFSCRIPT is ready.</span>
      <button className="font-medium text-accent hover:underline" onClick={() => waiting.postMessage({ type: "SKIP_WAITING" })}>
        Reload
      </button>
    </div>
  );
}
