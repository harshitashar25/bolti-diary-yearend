"use client";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n/ui";

/** Bottom sheet on a native <dialog>: focus trapping, Escape and background inertness come with it. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useT();
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="no-print mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-0 text-ink backdrop:bg-black/50 sm:mb-auto sm:rounded-3xl"
    >
      {open && (
        <div className="p-4 pb-8">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold">{title}</h2>
            <button onClick={onClose} className="btn-quiet">
              {t("बंद करें", "Close")}
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
