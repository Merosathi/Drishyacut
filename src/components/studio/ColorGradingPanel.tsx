import { RotateCcw } from "lucide-react";
import { ColorAdjustments, ColorFilterId } from "../../types/editor";
import { STUDIO_LUT_PRESETS } from "../../data/studio/lutsAndNewsroom";
import { DEFAULT_ADJUSTMENTS } from "../../data/presets";

interface ColorGradingPanelProps {
  adjustments: ColorAdjustments;
  onChange: (patch: Partial<ColorAdjustments>, filter?: ColorFilterId) => void;
}

const WHEEL_SWATCHES = [
  { label: "Neutral", hex: "#808080" },
  { label: "Cool Blue", hex: "#1b3a5f" },
  { label: "Teal", hex: "#0f4c5c" },
  { label: "Amber", hex: "#d9822b" },
  { label: "Gold", hex: "#e8c468" },
  { label: "Rose", hex: "#b84b6b" },
  { label: "Emerald", hex: "#1f5e43" },
  { label: "Slate", hex: "#2f3848" },
];

export function ColorGradingPanel({ adjustments, onChange }: ColorGradingPanelProps) {
  const wheelStrength = adjustments.wheelStrength ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9ea5b8]">
          Color Wheels & LUTs
        </span>
        <button
          onClick={() =>
            onChange(
              {
                ...DEFAULT_ADJUSTMENTS,
                tint: 0,
                highlights: 0,
                shadows: 0,
                sharpen: 0,
                liftHex: undefined,
                gammaHex: undefined,
                gainHex: undefined,
                wheelStrength: 0,
              },
              "original"
            )
          }
          className="flex items-center gap-1 text-[10px] text-[#8a91a6] hover:text-white cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      {/* Studio LUT Presets */}
      <div className="space-y-1.5">
        <div className="text-[10px] text-[#7e8599] uppercase tracking-wider">Film & News LUTs</div>
        <div className="grid grid-cols-2 gap-1.5">
          {STUDIO_LUT_PRESETS.map((lut) => (
            <button
              key={lut.id}
              onClick={() => onChange(lut.adjustments, lut.filter)}
              className="text-left px-2 py-1.5 rounded-md bg-[#181b23] hover:bg-[#232836] border border-[#282d3c] hover:border-[#38bdf8]/60 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-medium text-[#e6e8f0] truncate">{lut.name}</div>
              <div className="flex items-center gap-1 mt-1">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/20"
                  style={{ background: lut.adjustments.liftHex || "#181b23" }}
                />
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/20"
                  style={{ background: lut.adjustments.gammaHex || "#64748b" }}
                />
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/20"
                  style={{ background: lut.adjustments.gainHex || "#e2e8f0" }}
                />
                <span className="text-[9px] text-[#7e8599] ml-auto">{lut.category}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 3-Way Color Wheel Tint Controls */}
      <div className="space-y-2.5 pt-2 border-t border-[#232734]">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#c0c5d4]">Wheel Strength</span>
          <span className="font-mono text-[#38bdf8]">{wheelStrength}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={wheelStrength}
          onChange={(e) => onChange({ wheelStrength: Number(e.target.value) })}
          className="w-full accent-[#38bdf8]"
        />

        {(
          [
            { key: "liftHex", label: "Lift (Shadows)" },
            { key: "gammaHex", label: "Gamma (Midtones)" },
            { key: "gainHex", label: "Gain (Highlights)" },
          ] as const
        ).map((wheel) => {
          const val = adjustments[wheel.key] || "#808080";
          return (
            <div key={wheel.key} className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-[#9ea5b8]">
                <span>{wheel.label}</span>
                <label className="flex items-center gap-1 cursor-pointer">
                  <span className="font-mono text-[#7e8599]">{val}</span>
                  <input
                    type="color"
                    value={val}
                    onChange={(e) =>
                      onChange({
                        [wheel.key]: e.target.value,
                        wheelStrength: Math.max(25, wheelStrength),
                      })
                    }
                    className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
              <div className="flex items-center gap-1">
                {WHEEL_SWATCHES.map((s) => (
                  <button
                    key={s.hex}
                    title={s.label}
                    onClick={() =>
                      onChange({
                        [wheel.key]: s.hex,
                        wheelStrength: s.hex === "#808080" ? wheelStrength : Math.max(25, wheelStrength),
                      })
                    }
                    className={`w-5 h-5 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                      val.toLowerCase() === s.hex.toLowerCase()
                        ? "border-white ring-1 ring-[#38bdf8]"
                        : "border-white/20"
                    }`}
                    style={{ background: s.hex }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Recovery & Sharpen */}
      <div className="space-y-2.5 pt-2 border-t border-[#232734]">
        {(
          [
            { key: "highlights", label: "Highlights", min: -50, max: 50, def: 0 },
            { key: "shadows", label: "Shadows", min: -50, max: 50, def: 0 },
            { key: "tint", label: "Green / Magenta Tint", min: -50, max: 50, def: 0 },
            { key: "sharpen", label: "Sharpen", min: 0, max: 100, def: 0 },
          ] as const
        ).map((s) => {
          const val = adjustments[s.key] ?? s.def;
          return (
            <div key={s.key} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#c0c5d4]">{s.label}</span>
                <span className="font-mono text-[#9ea5b8]">{val}</span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                value={val}
                onChange={(e) => onChange({ [s.key]: Number(e.target.value) })}
                className="w-full accent-[#e85d35]"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
