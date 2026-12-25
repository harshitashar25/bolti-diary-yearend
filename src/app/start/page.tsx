"use client";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { useT } from "@/lib/i18n/ui";

export default function Start() {
  const t = useT();
  return (
    <AuthForm
      title={t("अपनी टीम बनाइए", "Start your team")}
      intro={t("आप सुपरवाइज़र होंगी। इसके बाद इलाक़े, आशा और एएनएम जोड़िए।", "You will be the supervisor. Next you add areas, ASHAs and the nurse.")}
      endpoint="/api/auth/signup"
      submitLabel={t("टीम बनाइए", "Create the team")}
      fields={[
        { name: "team", hi: "टीम या स्वास्थ्य केंद्र का नाम", en: "Team or health centre", autoComplete: "organization" },
        { name: "village", hi: "गाँव या ब्लॉक", en: "Village or block" },
        { name: "name", hi: "आपका नाम", en: "Your name", autoComplete: "name" },
        { name: "phone", hi: "आपका फ़ोन नंबर", en: "Your phone number", type: "tel", autoComplete: "username" },
        { name: "pin", hi: "6 अंकों का PIN चुनिए", en: "Choose a 6-digit PIN", type: "pin", autoComplete: "new-password" },
      ]}
    >
      <p className="text-ink-soft">{t("यह हैकाथॉन में बना संस्करण है। असली मरीज़ों की जानकारी न डालें।", "This is a hackathon build. Do not enter real patients' details.")}</p>
      <Link href="/login" className="btn-quiet">{t("पहले से टीम है? साइन इन", "Already have a team? Sign in")}</Link>
    </AuthForm>
  );
}
