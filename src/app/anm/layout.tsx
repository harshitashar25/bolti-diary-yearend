"use client";
import { RequireRole } from "@/lib/client/session";
import { PracticeBar } from "@/components/PracticeBar";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole roles={["anm", "admin"]}>
      <PracticeBar />
      {children}
    </RequireRole>
  );
}
