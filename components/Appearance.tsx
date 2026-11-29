"use client";

import { useTheme, type ThemeChoice } from "@/lib/theme";

/**
 * Three chips, not a switch.
 *
 * A two-state control cannot express "auto", and a two-state control labelled Light/Dark leaves a
 * reader asking which one their phone is. Naming all three answers both questions in one row, and
 * the chips carry the same geometry as every other choice in the app: pressed ones are a plate.
 */
const OPTIONS: { key: ThemeChoice; label: string }[] = [
  { key: "auto", label: "Auto" },
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
];

export function Appearance() {
  const { choice, set } = useTheme();

  return (
    <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-1.5">
      {OPTIONS.map((option) => {
        const on = option.key === choice;
        return (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => set(option.key)}
            className={[
              "flex items-center justify-center rounded-md border px-2 py-2.5",
              on ? "plate border-ink" : "border-line text-muted active:bg-surface",
            ].join(" ")}
          >
            <span className="label">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
