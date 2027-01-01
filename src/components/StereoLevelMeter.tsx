import { useEffect, useRef } from "react";

interface StereoLevelMeterProps {
  getLevels: () => { lDb: number; rDb: number };
  isPlaying: boolean;
}

const DB_MARKS = [0, -6, -12, -24, -36, -48];

function dbToNormalized(db: number): number {
  const clamped = Math.max(-54, Math.min(0, db));
  // Slight perceptual curve matching broadcast Premiere Pro VU meters
  return Math.pow((clamped + 54) / 54, 1.15);
}

/**
 * Premiere Pro-style vertical stereo L/R dB audio level meter
 * with green → yellow → red zones, dB scale ticks, and peak-hold indicators.
 */
export function StereoLevelMeter({ getLevels, isPlaying }: StereoLevelMeterProps) {
  const barLRef = useRef<HTMLDivElement | null>(null);
  const barRRef = useRef<HTMLDivElement | null>(null);
  const holdLRef = useRef<HTMLDivElement | null>(null);
  const holdRRef = useRef<HTMLDivElement | null>(null);
  const clipLRef = useRef<HTMLDivElement | null>(null);
  const clipRRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    let dispL = 0;
    let dispR = 0;
    let holdL = 0;
    let holdR = 0;
    let holdTimerL = 0;
    let holdTimerR = 0;
    let clipHoldL = 0;
    let clipHoldR = 0;

    const tick = () => {
      const { lDb, rDb } = isPlaying ? getLevels() : { lDb: -60, rDb: -60 };
      const targetL = dbToNormalized(lDb);
      const targetR = dbToNormalized(rDb);

      // Fast attack, smooth ballistics decay (Premiere Pro style)
      dispL = targetL > dispL ? targetL : dispL * 0.86;
      dispR = targetR > dispR ? targetR : dispR * 0.86;
      if (dispL < 0.002) dispL = 0;
      if (dispR < 0.002) dispR = 0;

      if (dispL >= holdL) {
        holdL = dispL;
        holdTimerL = 42;
      } else if (holdTimerL > 0) {
        holdTimerL--;
      } else {
        holdL = Math.max(dispL, holdL * 0.94);
      }

      if (dispR >= holdR) {
        holdR = dispR;
        holdTimerR = 42;
      } else if (holdTimerR > 0) {
        holdTimerR--;
      } else {
        holdR = Math.max(dispR, holdR * 0.94);
      }

      if (lDb > -0.5) clipHoldL = 60;
      else if (clipHoldL > 0) clipHoldL--;
      if (rDb > -0.5) clipHoldR = 60;
      else if (clipHoldR > 0) clipHoldR--;

      if (barLRef.current) barLRef.current.style.clipPath = `inset(${(1 - dispL) * 100}% 0 0 0)`;
      if (barRRef.current) barRRef.current.style.clipPath = `inset(${(1 - dispR) * 100}% 0 0 0)`;

      if (holdLRef.current) {
        holdLRef.current.style.bottom = `${Math.min(99, holdL * 100)}%`;
        holdLRef.current.style.opacity = holdL > 0.02 ? "1" : "0";
      }
      if (holdRRef.current) {
        holdRRef.current.style.bottom = `${Math.min(99, holdR * 100)}%`;
        holdRRef.current.style.opacity = holdR > 0.02 ? "1" : "0";
      }
      if (clipLRef.current) clipLRef.current.style.backgroundColor = clipHoldL > 0 ? "#ef4444" : "#22262e";
      if (clipRRef.current) clipRRef.current.style.backgroundColor = clipHoldR > 0 ? "#ef4444" : "#22262e";

      if (isPlaying || dispL > 0.002 || dispR > 0.002 || holdL > 0.02 || holdR > 0.02) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [getLevels, isPlaying]);

  return (
    <div
      className="w-[46px] shrink-0 bg-[#15171b] border-l border-[#262a33] flex flex-col py-1.5 px-1 select-none"
      title="Master Audio Level Meter (dB)"
    >
      {/* Peak Clip LEDs */}
      <div className="flex gap-1 justify-end pr-0.5 mb-1 shrink-0">
        <div ref={clipLRef} className="w-[9px] h-[5px] rounded-[1px] bg-[#22262e]" />
        <div ref={clipRRef} className="w-[9px] h-[5px] rounded-[1px] bg-[#22262e]" />
      </div>

      {/* Meter Body + dB Scale */}
      <div className="flex-1 min-h-0 flex items-stretch gap-1">
        {/* dB Scale Labels */}
        <div className="relative flex-1 text-[8px] font-mono text-[#7c8496] leading-none text-right pr-0.5">
          {DB_MARKS.map((db) => {
            const pct = dbToNormalized(db) * 100;
            return (
              <span
                key={db}
                style={{ bottom: `${pct}%` }}
                className="absolute right-0.5 translate-y-1/2"
              >
                {db}
              </span>
            );
          })}
        </div>

        {/* L & R Gradient Bars */}
        <div className="flex gap-[3px] shrink-0 py-0.5">
          {[
            { barRef: barLRef, holdRef: holdLRef },
            { barRef: barRRef, holdRef: holdRRef },
          ].map((ch, idx) => (
            <div
              key={idx}
              className="relative w-[9px] h-full bg-[#0d0f13] rounded-[1px] overflow-hidden border border-[#232730]"
            >
              {/* Full height gradient clipped from top according to live dB */}
              <div
                ref={ch.barRef}
                className="absolute inset-0"
                style={{
                  clipPath: "inset(100% 0 0 0)",
                  background:
                    "linear-gradient(to top, #2fb859 0%, #34cc62 56%, #d9d63f 78%, #f59e0b 90%, #ef4444 100%)",
                }}
              />
              {/* Subtle horizontal segment lines like Premiere Pro */}
              <div
                className="absolute inset-0 pointer-events-none opacity-25"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(to top, transparent, transparent 3px, #0a0c10 3px, #0a0c10 4px)",
                }}
              />
              {/* Peak hold bar */}
              <div
                ref={ch.holdRef}
                className="absolute left-0 right-0 h-[1.5px] bg-[#f4f7fb] opacity-0 pointer-events-none"
                style={{ bottom: "0%" }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* L / R Channel Footer */}
      <div className="flex justify-end gap-[7px] pr-1 pt-1 text-[8px] font-mono text-[#7c8496] shrink-0">
        <span>L</span>
        <span>R</span>
      </div>
    </div>
  );
}
