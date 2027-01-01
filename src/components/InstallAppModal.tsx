import { useState } from "react";
import {
  CheckCircle2,
  Download,
  Laptop,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from "lucide-react";

type PlatformTab = "desktop" | "android" | "ios";

interface InstallAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
  onTriggerInstall: () => Promise<boolean>;
}

export function InstallAppModal({
  isOpen,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  isAndroid,
  isInIframe,
  onTriggerInstall,
}: InstallAppModalProps) {
  const [activeTab, setActiveTab] = useState<PlatformTab>(() => {
    if (isIOS) return "ios";
    if (isAndroid) return "android";
    return "desktop";
  });
  const [installing, setInstalling] = useState(false);

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    setInstalling(true);
    try {
      const ok = await onTriggerInstall();
      if (ok) onClose();
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#111319] border border-[#2a2f3f] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#232734] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="DrishyaCut"
              className="w-10 h-10 rounded-xl shadow-md shrink-0"
            />
            <div>
              <h2 className="text-base font-bold text-white leading-tight">
                Install DrishyaCut
              </h2>
              <p className="text-xs text-[#8a91a6]">
                Run as a fast standalone desktop or mobile app
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close install dialog"
            className="p-1.5 rounded-lg text-[#8a91a6] hover:text-white hover:bg-[#1e222e] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {isInstalled ? (
            <div className="rounded-xl bg-[#2d9b8f]/15 border border-[#2d9b8f]/40 p-4 flex items-center gap-3 text-sm text-[#a7f3d0]">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>DrishyaCut is already installed on this device.</span>
            </div>
          ) : isInstallable ? (
            <button
              onClick={handleInstallClick}
              disabled={installing}
              className="w-full py-3 rounded-xl bg-[#e85d35] hover:bg-[#f26c44] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-lg shadow-[#e85d35]/20"
            >
              <Download className="w-4 h-4" />
              <span>{installing ? "Opening Installer..." : "Download & Install Now"}</span>
            </button>
          ) : null}

          {isInIframe && !isInstalled && (
            <div className="rounded-xl bg-[#181b23] border border-[#2d3345] p-3.5 text-xs text-[#c5cada] leading-relaxed space-y-2.5">
              <p>
                Browser security blocks one-click install inside embedded preview frames. Open DrishyaCut in its own browser tab to install it directly.
              </p>
              <a
                href={typeof window !== "undefined" ? window.location.href : "/"}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#081018] font-semibold text-xs transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Open Full App to Install</span>
              </a>
            </div>
          )}

          {/* Platform tabs */}
          <div className="grid grid-cols-3 gap-1.5 bg-[#0b0c10] p-1 rounded-xl border border-[#232734]">
            <button
              onClick={() => setActiveTab("desktop")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "desktop"
                  ? "bg-[#1e2230] text-white"
                  : "text-[#8a91a6] hover:text-white"
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>Computer</span>
            </button>
            <button
              onClick={() => setActiveTab("android")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "android"
                  ? "bg-[#1e2230] text-white"
                  : "text-[#8a91a6] hover:text-white"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Android</span>
            </button>
            <button
              onClick={() => setActiveTab("ios")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "ios"
                  ? "bg-[#1e2230] text-white"
                  : "text-[#8a91a6] hover:text-white"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>iPhone / iPad</span>
            </button>
          </div>

          {activeTab === "desktop" && (
            <div className="rounded-xl bg-[#161922] border border-[#252a38] p-4 space-y-2.5 text-xs text-[#cfd4e3] leading-relaxed">
              <div className="font-semibold text-white text-sm">
                Windows / Mac (Chrome or Edge)
              </div>
              <p>
                1. Click the <span className="font-semibold text-[#ffab91]">Install icon</span> on the right side of the browser address bar.
              </p>
              <p>
                2. Click <span className="font-semibold text-white">Install</span> in the popup — DrishyaCut will launch in its own app window and create a Desktop shortcut.
              </p>
              <p className="text-[#8a91a6]">
                Alternatively, open the browser menu (<MoreVertical className="w-3 h-3 inline -mt-0.5" />) → <span className="text-[#cfd4e3]">Save and share</span> → <span className="text-[#cfd4e3]">Install DrishyaCut</span>.
              </p>
            </div>
          )}

          {activeTab === "android" && (
            <div className="rounded-xl bg-[#161922] border border-[#252a38] p-4 space-y-2.5 text-xs text-[#cfd4e3] leading-relaxed">
              <div className="font-semibold text-white text-sm">
                Android Phone (Google Chrome)
              </div>
              <p>
                1. Tap the three-dot menu (<MoreVertical className="w-3 h-3 inline -mt-0.5" />) in the top-right corner of Chrome.
              </p>
              <p>
                2. Tap <span className="font-semibold text-white">Install app</span> or <span className="font-semibold text-white">Add to Home screen</span>.
              </p>
              <p>
                3. Confirm by tapping <span className="font-semibold text-[#ffab91]">Install</span>.
              </p>
            </div>
          )}

          {activeTab === "ios" && (
            <div className="rounded-xl bg-[#161922] border border-[#252a38] p-4 space-y-2.5 text-xs text-[#cfd4e3] leading-relaxed">
              <div className="font-semibold text-white text-sm">
                iPhone / iPad (Safari)
              </div>
              <p>
                1. Tap the <Share className="w-3.5 h-3.5 inline -mt-0.5 text-[#38bdf8]" /> <span className="font-semibold text-white">Share</span> button in Safari toolbar.
              </p>
              <p>
                2. Scroll down and tap <PlusSquare className="w-3.5 h-3.5 inline -mt-0.5 text-[#e85d35]" /> <span className="font-semibold text-white">Add to Home Screen</span>.
              </p>
              <p>
                3. Tap <span className="font-semibold text-[#ffab91]">Add</span> in the top-right corner.
              </p>
            </div>
          )}

          <div className="flex items-center justify-end pt-1">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#1d212c] hover:bg-[#272c3a] text-xs font-medium text-[#e6e8f0] transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
