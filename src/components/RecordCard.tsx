"use client";
import { useState } from "react";
import type { RecordField, RecordFields, VisitType, FieldDef } from "@/lib/core/types";
import { schemaFor } from "@/lib/core/schemas";
import { useT } from "@/lib/i18n/ui";
import { fmtValue, sourceLabel, statusLabel } from "./format";

function Row({ n, hi, en, def, field, danger, onTap }: { n: number; hi: string; en: string; def?: FieldDef; field?: RecordField; danger?: boolean; onTap?: () => void }) {
  const t = useT();
  const st = statusLabel(field, t);
  const Tag = onTap ? "button" : "div";
  return (
    <li className="border-b border-rule last:border-0">
      <Tag
        onClick={onTap}
        className={`flex min-h-tap w-full items-center gap-3 py-2 pr-3 text-left ${onTap ? "hover:bg-brand-light/60" : ""} ${danger ? "bg-danger-light" : ""}`}
      >
        <span className="w-10 shrink-0 text-center text-sm text-ink-soft">{n}</span>
        <span className="min-w-0 flex-1 font-medium leading-tight">{t(hi, en)}</span>
        <span className="max-w-[45%] text-right leading-tight">
          <span className={`block break-words font-bold ${danger ? "text-danger" : ""}`}>{fmtValue(field?.value, t, def)}</span>
          <span className={`block text-sm ${st?.cls ?? "text-ink-soft"}`}>{st?.text ?? sourceLabel(field, t)}</span>
        </span>
      </Tag>
    </li>
  );
}

/** One page of the HBNC or ANC register. Tapping a row shows the words it came from. */
export function RecordCard({ type, fields, dangerIds, onFieldTap }: { type: VisitType; fields: RecordFields; dangerIds?: Set<string>; onFieldTap?: (id: string) => void }) {
  const schema = schemaFor(type);
  const t = useT();
  const [more, setMore] = useState(false);
  return (
    <section className="register">
      <h2 className="border-b border-rule py-2 pl-14 pr-3 font-bold text-brand">{t(schema.titleHi, schema.titleEn)}</h2>
      <ol>
        {schema.fields.map((d, i) => (
          <Row key={d.id} n={i + 1} hi={d.labelHi} en={d.labelEn} def={d} field={fields[d.id]} danger={dangerIds?.has(d.id)} onTap={onFieldTap && (() => onFieldTap(d.id))} />
        ))}
        {more &&
          schema.derived.map((d, i) => (
            <Row key={d.id} n={schema.fields.length + i + 1} hi={d.labelHi} en={d.labelEn} field={fields[d.id]} />
          ))}
      </ol>
      <button className="btn-quiet relative w-full rounded-none border-t border-rule bg-white" aria-expanded={more} onClick={() => setMore((x) => !x)}>
        {more
          ? t("अपने-आप भरे खाने छुपाएँ", "Hide the columns filled automatically")
          : t(`अपने-आप भरे ${schema.derived.length} खाने देखें`, `Show ${schema.derived.length} columns filled automatically`)}
      </button>
    </section>
  );
}
