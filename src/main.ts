import { mount } from "svelte";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App.svelte";
import Widget from "./Widget.svelte";
import Island from "./Island.svelte";
import "./app.css";

// Same page for the overlay, the screen widgets (windows "widget-<kind>")
// and the island notifications (windows "island-<screen>").
const label = getCurrentWindow().label;
const root = label.startsWith("widget-") ? Widget : label.startsWith("island-") ? Island : App;
const app = mount(root, { target: document.getElementById("app")! });

export default app;
