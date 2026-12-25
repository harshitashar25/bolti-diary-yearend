"use client";
import { useEffect } from "react";
import { RequireRole, useUser } from "@/lib/client/session";
import { startSync } from "@/lib/client/sync";
import { startQueue } from "@/lib/client/queue";
import { ashaOf } from "@/lib/client/runVisit";
import { PracticeBar } from "@/components/PracticeBar";

function Background() {
  const { id, name, village } = useUser();
  useEffect(() => {
    const stops = [startSync(), startQueue(ashaOf({ id, name, village }))];
    return () => stops.forEach((s) => s());
  }, [id, name, village]);
  return null;
}

export default function AshaLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole roles={["asha"]}>
      <Background />
      <PracticeBar />
      {children}
    </RequireRole>
  );
}
