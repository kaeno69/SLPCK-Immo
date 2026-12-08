// Départements : tag d'affichage et sélecteur (69, 42, 01 proposés + « Autre »).
import React, { useState } from "react";
import { DEPARTEMENTS_PROPOSES } from "@laeti/core";

export const DeptTag = ({ d }: { d: string }) => <span className="dept" title={`Département ${d}`}>{d}</span>;
export const DeptTags = ({ list }: { list: string[] }) => <>{list.map((d) => <DeptTag key={d} d={d} />)}</>;

const clean = (v: string) => v.toUpperCase().replace(/[^0-9AB]/g, "").slice(0, 3);
const valid = (v: string) => /^(\d{2,3}|2A|2B)$/.test(v);

/**
 * Sélecteur de département(s). `extra` = départements déjà utilisés ailleurs,
 * ajoutés comme boutons après 69, 42 et 01.
 */
export function DeptPicker({ value, onChange, multiple, extra = [] }: {
  value: string[]; onChange: (v: string[]) => void; multiple?: boolean; extra?: string[];
}) {
  const known = DEPARTEMENTS_PROPOSES.map(([c]) => c);
  const choices: [string, string][] = [...DEPARTEMENTS_PROPOSES, ...[...new Set([...extra, ...value])].filter((c) => c && !known.includes(c)).sort().map((c) => [c, ""] as [string, string])];
  const [other, setOther] = useState(false);
  const [draft, setDraft] = useState("");
  const toggle = (c: string) => onChange(value.includes(c) ? value.filter((x) => x !== c) : multiple ? [...value, c].sort() : [c]);
  const add = () => { if (!valid(draft)) return; onChange(multiple ? [...new Set([...value, draft])].sort() : [draft]); setDraft(""); setOther(false); };

  return (
    <div>
      <div className="dept-pick" role="group" aria-label="Département">
        {choices.map(([c, label]) => (
          <button key={c} type="button" aria-pressed={value.includes(c)} onClick={() => toggle(c)}>
            <b>{c}</b>{label && <small>{label}</small>}
          </button>
        ))}
        <button type="button" aria-pressed={other} onClick={() => setOther(!other)}><b>Autre</b><small>ajouter</small></button>
      </div>
      {other && (
        <div className="row gap-s" style={{ marginTop: 8 }}>
          <input className="input" style={{ maxWidth: 140 }} value={draft} maxLength={3} inputMode="numeric" placeholder="Ex. : 38" aria-label="Autre département"
            onChange={(e) => setDraft(clean(e.target.value))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
          <button type="button" className="btn soft" disabled={!valid(draft)} onClick={add}>Ajouter</button>
        </div>
      )}
    </div>
  );
}
