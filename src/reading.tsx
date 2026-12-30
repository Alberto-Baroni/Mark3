import { ui } from "./locale";
import { useState } from "react";

const widths = ["760px", "1200px", "none"];
const defaults = { width: 0, zoom: 100, font: 16 };

function loadReading() {
  const saved = new URLSearchParams(localStorage.getItem("reading") ?? "");
  const settings = { ...defaults };
  for (const key of ["width", "zoom", "font"] as const) {
    const value = Number(saved.get(key));
    const [min, max] = key === "width" ? [0, widths.length - 1]
      : key === "zoom" ? [50, 200] : [12, 32];
    if (Number.isInteger(value) && value >= min && value <= max)
      settings[key] = value;
  }
  return settings;
}

export function useReading() {
  const [settings, setSettings] = useState(loadReading);
  function update(change: Partial<typeof defaults>) {
    const next = { ...settings, ...change };
    setSettings(next);
    const saved = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) saved.set(key, String(value));
    localStorage.setItem("reading", saved.toString());
    return next;
  }
  return {
    settings, update,
    style: {
      maxWidth: widths[settings.width],
      zoom: settings.zoom / 100,
      fontSize: settings.font,
    },
    controls: (
      <div id="reading" role="group" aria-label={ui("Opzioni di lettura")}>
        <label>
          {ui("Larghezza")}
          <select value={settings.width}
            onChange={(e) => update({ width: Number(e.target.value) })}>
            <option value="0">Standard</option>
            <option value="1">{ui("Ampia")}</option>
            <option value="2">{ui("Tutta la larghezza")}</option>
          </select>
        </label>
        <label>
          Zoom <strong>{settings.zoom}%</strong>
          <input type="range" aria-label="Zoom" min="50" max="200" step="5"
            value={settings.zoom} aria-valuetext={settings.zoom + "%"}
            onChange={(e) => update({ zoom: e.target.valueAsNumber })} />
        </label>
        <label>
          {ui("Dimensione caratteri")} <strong>{settings.font} px</strong>
          <input type="range" aria-label={ui("Dimensione caratteri")} min="12" max="32"
            value={settings.font} aria-valuetext={settings.font + " px"}
            onChange={(e) => update({ font: e.target.valueAsNumber })} />
        </label>
        <button onClick={() => update(defaults)}>{ui("Ripristina valori iniziali")}</button>
      </div>
    ),
  };
}
