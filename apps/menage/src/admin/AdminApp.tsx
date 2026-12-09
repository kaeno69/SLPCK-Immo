// Espace gestionnaire.
import React from "react";
import { TabBar } from "@laeti/ui";
import type { Dashboard } from "@laeti/core";
import { useApp, useData, useNav } from "../app";
import { AdminPlanning } from "./Planning";
import { AdminMission, MissionForm } from "./Mission";
import { AdminReports } from "./Reports";
import { Properties, PropertyForm } from "./Properties";
import { Agents, AgentForm } from "./Agents";
import { Recap } from "./Recap";
import { Compta } from "./Compta";
import { Upsell, UpsellItemForm, UpsellOrderView, useUpsell } from "./Upsell";
import { Settings, Admins, AdminForm } from "./Settings";

export const useDash = () => useData<Dashboard>("dash", (api) => api.call("dashboard"));

export function AdminApp() {
  const nav = useNav();
  const { me } = useApp();
  const { data } = useDash();
  const up = useUpsell();
  const v = nav.view;
  let screen: React.ReactNode;
  if (v?.type === "mission") screen = <AdminMission id={v.id} />;
  else if (v?.type === "missionForm") screen = <MissionForm missionId={v.id} kind={v.kind} />;
  else if (v?.type === "property") screen = <PropertyForm id={v.id} />;
  else if (v?.type === "agent") screen = <AgentForm id={v.id} />;
  else if (v?.type === "admins") screen = <Admins />;
  else if (v?.type === "adminForm") screen = <AdminForm id={v.id} />;
  else if (v?.type === "upsellOrder") screen = <UpsellOrderView id={v.id} />;
  else if (v?.type === "upsellItem") screen = <UpsellItemForm id={v.id} />;
  else screen = { planning: <AdminPlanning />, reports: <AdminReports />, properties: <Properties />, agents: <Agents />, recap: <Recap />, compta: <Compta />, upsell: <Upsell />, settings: <Settings /> }[nav.tab] ?? <AdminPlanning />;

  const toValidate = data?.missions.filter((m) => m.status === "terminee").length;
  const newReports = data?.reports.filter((r) => r.status === "nouveau").length;
  return (
    <div className="has-side">
      <main>{screen}</main>
      <TabBar current={nav.tab} onSelect={nav.setTab}
        brand={<div className="brand">SLPCK CORP<small>{me.account.name}</small></div>}
        tabs={[
          { key: "planning", label: "Planning", icon: "cal", badge: toValidate },
          { key: "reports", label: "Signalements", short: "Alertes", icon: "alert", badge: newReports },
          { key: "upsell", label: "Upsell", icon: "gift", badge: up.data?.orders.filter((o) => o.status === "en_attente").length },
          { key: "properties", label: "Logements", short: "Logem.", icon: "home" },
          { key: "agents", label: "Agents", icon: "users" },
          { key: "recap", label: "Récap", icon: "chart" },
          { key: "compta", label: "Comptabilité", short: "Compta", icon: "euro" },
          { key: "settings", label: "Réglages", short: "Réglages", icon: "gear" },
        ]} />
    </div>
  );
}
