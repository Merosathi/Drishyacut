import { Keyboard, X } from "lucide-react";

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string[]; action: string }>;
}> = [
  {
    title: "Playback & Shuttle",
    items: [
      { keys: ["Space"], action: "Play / Pause" },
      { keys: ["J"], action: "Jump back 1s" },
      { keys: ["K"], action: "Pause playback" },
      { keys: ["L"], action: "Step forward 1s / Play" },
      { keys: ["←", "→"], action: "Frame step (0.04s)" },
      { keys: ["Shift", "←/→"], action: "Step 0.5s" },
    ],
  },
  {
    title: "Timeline Editing",
    items: [
      { keys: ["V"], action: "Select tool" },
      { keys: ["C"], action: "Razor Cut tool (click to split Video + Audio)" },
      { keys: ["S", "Ctrl+K"], action: "Split Video + Audio at playhead" },
      { keys: ["Q"], action: "Ripple trim start to playhead" },
      { keys: ["W"], action: "Ripple trim end to playhead" },
      { keys: ["M"], action: "Add marker at playhead" },
      { keys: ["-", "+"], action: "Deep zoom out / in timeline tracks" },
      { keys: ["Ctrl", "D"], action: "Duplicate selected item" },
      { keys: ["Delete"], action: "Delete selected item" },
    ],
  },
  {
    title: "History & Studio",
    items: [
      { keys: ["Ctrl", "Z"], action: "Undo" },
      { keys: ["Ctrl", "Y"], action: "Redo (or Ctrl+Shift+Z)" },
      { keys: ["?"], action: "Toggle shortcuts sheet" },
    ],
  },
];

export function ShortcutsModal({ isOpen, onClose }: ShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-[#13151b] border border-[#2a2f3e] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#232734] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#e85d35]" />
            <h2 className="text-sm font-semibold text-white">Keyboard Shortcuts</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#7e8599]">
                {group.title}
              </h3>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.action}
                    className="flex items-center justify-between py-1 px-2 rounded-md hover:bg-[#1a1d26]"
                  >
                    <span className="text-xs text-[#d2d6e3]">{item.action}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 py-0.5 rounded bg-[#0b0c10] border border-[#2d3345] font-mono text-[10px] text-[#f2f3f7]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
