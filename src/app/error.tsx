"use client";
import { useT } from "@/lib/i18n/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (
    <main className="mx-auto grid max-w-md gap-4 p-6">
      <h1 className="text-3xl font-bold">{t("यह स्क्रीन नहीं खुली", "This screen did not open")}</h1>
      <p>{t("आपके रिकॉर्ड फ़ोन में सुरक्षित हैं।", "Your records are safe on this phone.")}</p>
      <button className="btn-primary" onClick={reset}>{t("फिर कोशिश करें", "Try again")}</button>
      <a href="/" className="btn-outline">{t("शुरुआत पर जाएँ", "Go to the start")}</a>
    </main>
  );
}
