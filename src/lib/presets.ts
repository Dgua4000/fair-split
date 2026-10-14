/**
 * Presets for the weighted calculator. The engine treats every weighted split
 * the same way (divide the total in proportion to the weights). A "preset" only
 * changes the WORDING in the UI: what the weight is called and what unit it is in.
 */
import type { Preset } from "./engine";

export interface PresetInfo {
  label: string;
  weightLabel: string;
  unit: string;
  hint: string;
}

export const PRESET_ORDER: Preset[] = ["rooms", "nights", "miles", "custom"];

export const PRESET_INFO: Record<Preset, PresetInfo> = {
  rooms: {
    label: "Unequal rooms",
    weightLabel: "Room size (sq ft)",
    unit: "sq ft",
    hint: "Bigger or nicer rooms pay more. Use square footage, or any score you all agree on.",
  },
  nights: {
    label: "Nights stayed",
    weightLabel: "Nights stayed",
    unit: "nights",
    hint: "Everyone pays in proportion to how long they stayed.",
  },
  miles: {
    label: "Miles traveled",
    weightLabel: "Miles traveled",
    unit: "miles",
    hint: "Split a road trip or rideshare by how far each person rode.",
  },
  custom: {
    label: "Custom weights",
    weightLabel: "Weight",
    unit: "",
    hint: "Any number works: bigger weight means a bigger share.",
  },
};
