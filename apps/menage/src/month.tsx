// Vue Mois « étiquettes par logement » : chaque jour affiche ses missions
// en petites étiquettes de la couleur de leur logement ; toucher un jour
// montre le détail en dessous. Utilisée par l'agent et le gestionnaire.
import React, { useMemo, useState } from "react";
import { Icon, IconButton } from "@laeti/ui";
import { STATUS_LABEL, capitalize, durationLabel, fdate, hm, minutesBetween, missionTitle, plural, propDept, type Mission, type PropertyInfo } from "@laeti/core";
import { AGENT_COLORS } from "./timegrid";

const PALETTE = ["#8970EC", "#5FC4D9", "#F3BC62", "#7FD6A4", "#FF8FB1", "#86B4F2", "#E59866", "#C9A0FF"];
const GENERIC = /^(appartement|appart|maison|studio|duplex|loft|villa|chambre|gîte|gite|t\d|f\d)$/i;

/** Nom court d'un logement pour une étiquette : « T2 », « Studio », « Écluses »… */
function shortNames(props: { id: string; name: string }[]) {
  const first = (n: string) => n.trim().split(/\s+/)[0] ?? n;
  const last = (n: string) => n.trim().split(/[\s·-]+/).filter(Boolean).pop() ?? n;
  const out: Record<string, string> = {};
  for (const p of props) {
    const f = first(p.name);
    const clash = props.some((q) => q.id !== p.id && first(q.name).toLowerCase() === f.toLowerCase());
    // Le premier mot (« T2 », « Studio »…), sauf si un autre logement commence pareil
    out[p.id] = clash ? (GENERIC.test(f) ? last(p.name) : `${f} ${last(p.name)}`) : f;
  }
  return out;
}

export function MonthLabels({ missions, properties, today, onOpen, showAgent, cleanerColor }: {
  missions: Mission[];
  /** Logements connus (pour des couleurs stables et la légende) */
  properties: PropertyInfo[];
  today: string;
  onOpen: (m: Mission) => void;
  /** Gestionnaire : affiche l'agent sur chaque mission du jour */
  showAgent?: boolean;
  cleanerColor?: (m: Mission) => string;
}) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [sel, setSel] = useState(today);

  // Couleur et nom court stables par logement
  const { color, short } = useMemo(() => {
    const all = [...properties];
    for (const m of missions) if (m.property && !all.some((p) => p.id === m.property!.id)) all.push(m.property);
    all.sort((a, b) => a.name.localeCompare(b.name));
    const color: Record<string, string> = {};
    all.forEach((p, i) => (color[p.id] = PALETTE[i % PALETTE.length]));
    return { color, short: shortNames(all) };
  }, [properties, missions]);

  const [y, mo] = month.split("-").map(Number);
  const inMonth = missions.filter((m) => m.date.startsWith(month));
  const live = inMonth.filter((m) => m.status !== "annulee");
  const planned = live.reduce((s, m) => s + minutesBetween(m.start_time, m.end_time), 0);
  const byDay: Record<string, Mission[]> = {};
  for (const m of inMonth) (byDay[m.date] ??= []).push(m);
  Object.values(byDay).forEach((l) => l.sort((a, b) => (a.start_time ?? "").localeCompare(b.start_time ?? "")));
  const legendIds = [...new Set(live.map((m) => m.property_id))];
  const legend = Object.keys(color).filter((id) => legendIds.includes(id))
    .map((id) => ({ id, name: short[id], color: color[id], dept: propDept(properties.find((p) => p.id === id) ?? missions.find((m) => m.property_id === id)?.property ?? {}) }));

  const firstDow = (new Date(y, mo - 1, 1).getDay() + 6) % 7, nDays = new Date(y, mo, 0).getDate();
  const shift = (k: number) => {
    const d = new Date(y, mo - 1 + k, 1);
    const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    setMonth(m); setSel(today.startsWith(m) ? today : `${m}-01`);
  };
  const day = sel.startsWith(month) ? sel : `${month}-01`;
  const dayList = byDay[day] ?? [];

  return (
    <div className="ml">
      <div className="row" style={{ margin: "14px 0 10px" }}>
        <IconButton icon="back" label="Mois précédent" onClick={() => shift(-1)} />
        <div className="grow" style={{ textAlign: "center" }}>
          <div className="t-h">{capitalize(new Date(y, mo - 1, 15).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }))}</div>
          <div className="t-muted">{live.length ? `${plural(live.length, "mission")} · ${durationLabel(planned)} prévues` : "Aucune mission ce mois-ci"}</div>
        </div>
        <button type="button" className="icon-btn" aria-label="Mois suivant" onClick={() => shift(1)}><Icon name="chevron" /></button>
      </div>

      {legend.length > 0 && (
        <div className="ml-legend">
          {legend.map((l) => <span key={l.id}><i style={{ background: l.color }} />{l.name}{l.dept && <b>{l.dept}</b>}</span>)}
        </div>
      )}

      <div className="ml-grid">
        {["L", "M", "M", "J", "V", "S", "D"].map((x, i) => <span key={i} className="ml-dow">{x}</span>)}
        {Array.from({ length: firstDow }, (_, i) => <span key={"e" + i} />)}
        {Array.from({ length: nDays }, (_, i) => {
          const k = `${month}-${String(i + 1).padStart(2, "0")}`, ms = byDay[k] ?? [];
          const cls = ["ml-day", k === today && "today", k === day && "sel", k < today && "past", ms.some((m) => m.status !== "annulee") && "busy"].filter(Boolean).join(" ");
          return (
            <button key={k} type="button" className={cls} onClick={() => setSel(k)} aria-label={`${fdate(k)} : ${plural(ms.length, "mission")}`} aria-pressed={k === day}>
              <span className="ml-n">{i + 1}</span>
              {ms.slice(0, 2).map((m) => (
                <span key={m.id} className={`ml-chip ${m.status}`} style={{ ["--c" as string]: color[m.property_id] ?? "#8970EC" }}>
                  {m.kind === "speciale" && m.title ? m.title.split(/\s+/)[0] : short[m.property_id] ?? m.property?.name}
                </span>
              ))}
              {ms.length > 2 && <span className="ml-more">+{ms.length - 2}</span>}
            </button>
          );
        })}
      </div>

      <div className="row" style={{ alignItems: "baseline", gap: 8, margin: "18px 4px 10px" }}>
        <span className="t-h">{capitalize(fdate(day, { weekday: "long", day: "numeric", month: "long" }))}</span>
        <span className="t-muted">{dayList.length ? plural(dayList.length, "mission") : "libre"}</span>
      </div>
      {dayList.length ? (
        <div className="stack">
          {dayList.map((m) => {
            const dept = propDept(m.property ?? {});
            const st = m.status === "a_faire" && m.date < today ? "En retard" : STATUS_LABEL[m.status];
            return (
              <button key={m.id} type="button" className={`ml-card ${m.status}`} onClick={() => onOpen(m)} style={{ ["--c" as string]: color[m.property_id] ?? "#8970EC" }}>
                <span className="ml-stub"><b>{m.start_time ? hm(m.start_time) : "Libre"}</b>{m.end_time && <small>→ {hm(m.end_time)}</small>}</span>
                <span className="ml-body">
                  <span className="row gap-s"><b className="grow ellipsis">{missionTitle(m)}</b>{dept && <span className="dept">{dept}</span>}</span>
                  {m.kind === "speciale" && <span className="t-muted">{m.property?.name}</span>}
                  <span className="row gap-s">
                    <span className={`ml-st ${m.status}`}>{st}</span>
                    {showAgent && <span className="t-muted" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <i style={{ width: 8, height: 8, borderRadius: "50%", background: cleanerColor?.(m) ?? AGENT_COLORS[0] }} />{m.cleaner?.name ?? "Sans agent"}</span>}
                  </span>
                </span>
                <Icon name="chevron" size={18} />
              </button>
            );
          })}
        </div>
      ) : <div className="ml-free">Journée libre</div>}
    </div>
  );
}
