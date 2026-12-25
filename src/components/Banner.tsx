export function Banner({ tone = "info", children }: { tone?: "info" | "warn" | "danger" | "ok"; children: React.ReactNode }) {
  const cls = {
    info: "bg-white border-rule",
    warn: "bg-warn-light border-warn",
    danger: "bg-danger-light border-danger",
    ok: "bg-brand-light border-brand",
  }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`break-words rounded-xl border px-3 py-2 ${cls}`}>
      {children}
    </div>
  );
}
