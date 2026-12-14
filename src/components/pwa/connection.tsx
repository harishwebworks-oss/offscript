"use client";
import { useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

export function ConnectionStatus() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="flex items-center gap-2 rounded-[var(--radius-sm)] bg-warn-soft px-2.5 py-1.5 text-xs text-warn">
      <span className="size-1.5 rounded-full bg-warn" aria-hidden />
      Offline. Drafts are kept on this device; AI steps resume when you reconnect.
    </div>
  );
}
