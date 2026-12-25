"use client";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { useT } from "@/lib/i18n/ui";

export default function Login() {
  const t = useT();
  return (
    <AuthForm
      title={t("साइन इन", "Sign in")}
      intro={t("फ़ोन नंबर और PIN आपकी सुपरवाइज़र ने दिया है।", "Use the phone number and PIN your supervisor gave you.")}
      endpoint="/api/auth/login"
      submitLabel={t("साइन इन करें", "Sign in")}
      fields={[
        { name: "phone", hi: "फ़ोन नंबर", en: "Phone number", type: "tel", autoComplete: "username" },
        { name: "pin", hi: "6 अंकों का PIN", en: "6-digit PIN", type: "pin", autoComplete: "current-password" },
      ]}
    >
      <p>{t("PIN भूल गईं? सुपरवाइज़र नया PIN दे सकती हैं।", "Forgot your PIN? Your supervisor can set a new one.")}</p>
      <Link href="/start" className="btn-outline">{t("नई टीम बनाइए", "Start a new team")}</Link>
    </AuthForm>
  );
}
