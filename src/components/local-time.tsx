"use client";
import { useEffect, useState } from "react";

/**
 * Renders a timestamp in the viewer's own locale and time zone. The server can't know either,
 * so it renders a stable ISO date first and the browser fills in the local format after mount.
 * This avoids hydration mismatches like "2:36 PM" (server) vs "2:36 pm" (browser).
 */
export function LocalTime({ iso, mode = "datetime" }: { iso: string; mode?: "date" | "datetime" }) {
  const [text, setText] = useState(iso.slice(0, 10));
  useEffect(() => {
    const d = new Date(iso);
    setText(mode === "date" ? d.toLocaleDateString() : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }));
  }, [iso, mode]);
  return <time dateTime={iso}>{text}</time>;
}
