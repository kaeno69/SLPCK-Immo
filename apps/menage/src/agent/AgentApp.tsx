// Espace agent de ménage.
import React from "react";
import { TabBar } from "@laeti/ui";
import type { MyMissions } from "@laeti/core";
import { useData, useNav } from "../app";
import { Home } from "./Home";
import { Planning, MissionsList } from "./Planning";
import { MissionView, ChecklistView, PhotosView } from "./Mission";
import { StockView, ReportForm, ReportsView } from "./Reports";
import { Profile } from "./Profile";

export const useMine = () => useData<MyMissions>("mine", (api) => api.call("my_missions"));

export function AgentApp() {
  const nav = useNav();
  const { data } = useMine();
  const v = nav.view;
  let screen: React.ReactNode;
  if (v?.type === "mission") screen = <MissionView id={v.id} />;
  else if (v?.type === "checklist") screen = <ChecklistView id={v.id} />;
  else if (v?.type === "photos") screen = <PhotosView id={v.id} kind={v.kind ?? "avant"} />;
  else if (v?.type === "stock") screen = <StockView tab={v.tab ?? "consommable"} />;
  else if (v?.type === "report") screen = <ReportForm missionId={v.missionId} />;
  else screen = { home: <Home />, planning: <Planning />, missions: <MissionsList />, reports: <ReportsView />, profile: <Profile /> }[nav.tab] ?? <Home />;

  return (
    <>
      <main>{screen}</main>
      <TabBar current={nav.tab} onSelect={nav.setTab} tabs={[
        { key: "home", label: "Accueil", icon: "home" },
        { key: "planning", label: "Planning", icon: "cal" },
        { key: "missions", label: "Missions", icon: "check" },
        { key: "reports", label: "Signaler", icon: "alert", badge: data?.open_reports },
        { key: "profile", label: "Profil", icon: "user" },
      ]} />
    </>
  );
}
