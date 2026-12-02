import { describe, expect, it } from "vitest";
import { DEFAULT_TABS, moveTab, parseTabs, serializeTabs, toggleTab } from "./tabs";

describe("tabs", () => {
  it("parses, keeps home and settings", () => {
    expect(parseTabs(undefined)).toEqual(DEFAULT_TABS.split(","));
    expect(parseTabs("notes,ghost,notes,tasks,!finance,!habits,!tables")).toEqual(["dashboard", "notes", "tasks", "settings"]);
    expect(parseTabs("!finance,!habits,!tables")).toEqual(["dashboard", "settings"]);
  });
  it("hides and shows a tab at its usual place", () => {
    const t = parseTabs("dashboard,tasks,notes,settings,!finance,!habits,!tables");
    expect(toggleTab(t, "tasks")).toEqual(["dashboard", "notes", "settings"]);
    expect(toggleTab(t, "agenda")).toEqual(["dashboard", "tasks", "agenda", "notes", "settings"]);
    expect(toggleTab(t, "settings")).toBe(t); // locked
  });
  it("moves a tab", () => {
    const t = parseTabs("dashboard,tasks,notes,settings,!finance,!habits,!tables");
    expect(moveTab(t, "notes", -1)).toEqual(["dashboard", "notes", "tasks", "settings"]);
    expect(moveTab(t, "dashboard", -1)).toBe(t);
  });

  it("a newer tab shows up in an older saved list, unless hidden", () => {
    const old = "dashboard,tasks,projects,agenda,notes,activity,claude,settings";
    expect(parseTabs(old)).toEqual(["dashboard", "tasks", "projects", "agenda", "habits", "tables", "finance", "notes", "activity", "claude", "settings"]);
    // A list saved with Finance already in it still gets Habitudes.
    expect(parseTabs("dashboard,tasks,agenda,finance,notes,settings")).toEqual(["dashboard", "tasks", "agenda", "habits", "tables", "finance", "notes", "settings"]);
    const saved = serializeTabs(toggleTab(parseTabs(old), "finance"));
    expect(saved).toContain("!finance");
    expect(parseTabs(saved)).not.toContain("finance");
    expect(parseTabs(serializeTabs(["dashboard", "notes", "settings"]))).toEqual(["dashboard", "notes", "settings"]);
  });
});
