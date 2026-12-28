export interface AlertShare {
  name: string;
  ward: number | string | null;
  ageDays?: number | null;
  reasons: string[];
}

export function digitsOnly(phone: string): string {
  return (phone || "").replace(/\D/g, "");
}

export function waAlertText(a: AlertShare): string {
  const age = typeof a.ageDays === "number" ? `, ${a.ageDays} दिन` : "";
  return `ख़तरा: ${a.name} (वार्ड ${a.ward ?? "?"})${age}। ${a.reasons.join(", ")}। कृपया देखें।`;
}

export function waAlertLink(phone: string, a: AlertShare): string {
  let d = digitsOnly(phone); // empty: WhatsApp then asks whom to send it to
  if (d.length === 10) d = `91${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(waAlertText(a))}`;
}

/** India's emergency ambulance number. */
export const AMBULANCE = "108";

export function telLink(phone: string): string {
  return `tel:${digitsOnly(phone)}`;
}
