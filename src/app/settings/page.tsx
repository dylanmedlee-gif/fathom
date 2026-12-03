import type { Metadata } from "next";
import { PageShell } from "@/components/PageShell";
import { SettingsForm } from "./SettingsForm";

export const metadata: Metadata = { title: "Settings · Fathom" };

export default function SettingsPage() {
  return (
    <PageShell title="Settings">
      <SettingsForm />
    </PageShell>
  );
}
