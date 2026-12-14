import type { Metadata } from "next";
import { Composer } from "@/components/studio/composer";

export const metadata: Metadata = { title: "Prompt Studio" };

export default function NewSessionPage() {
  return <Composer />;
}
