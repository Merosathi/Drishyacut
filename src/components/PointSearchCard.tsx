import React, { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  LocateFixed,
  Search,
  Trash2,
} from "lucide-react";
import { LocationPin, PinIconStyle } from "../types/locationStudio";

export interface GeocodePlaceItem {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  district: string;
  country: string;
  type: string;
}

interface PointSearchCardProps {
  pin: LocationPin;
  index: number;
  total: number;
  colors: string[];
  onChange: (id: string, patch: Partial<LocationPin>) => void;
  onSelectLocation: (pinId: string, item: GeocodePlaceItem) => void;
  onUseGpsForPoint: (pinId: string) => void;
  gpsLoading: boolean;
  onMove: (index: number, dir: -1 | 1) => void;
  onRemove: (id: string) => void;
  onUploadPhoto: (id: string) => void;
  nextDistanceLabel?: string;
}

export function PointSearchCard({
  pin,
  index,
  total,
  colors,
  onChange,
  onSelectLocation,
  onUseGpsForPoint,
  gpsLoading,
  onMove,
  onRemove,
  onUploadPhoto,
  nextDistanceLabel,
}: PointSearchCardProps) {
  const [query, setQuery] = useState(pin.label);
  const [results, setResults] = useState<GeocodePlaceItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const userTypingRef = useRef(false);

  // Sync label when changed externally (e.g., GPS or map click reverse-geocode)
  useEffect(() => {
    if (!userTypingRef.current) {
      setQuery(pin.label);
    }
  }, [pin.label]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        userTypingRef.current = false;
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  const runSearch = async (text: string) => {
    const q = text.trim();
    if (q.length < 2 || /^point\s+\d+$/i.test(q)) {
      setResults([]);
      setOpen(false);
      setErrorMsg(null);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setOpen(true);
    try {
      const res = await fetch(`/api/geocode/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Search unavailable");
        setResults([]);
        return;
      }
      const list = Array.isArray(data.results) ? (data.results as GeocodePlaceItem[]) : [];
      setResults(list);
      if (list.length === 0) setErrorMsg("No matching place found");
    } catch {
      setErrorMsg("Search unreachable");
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  // Debounced live search when user types inside the Point box
  useEffect(() => {
    if (!userTypingRef.current) return;
    const timer = setTimeout(() => {
      runSearch(query);
    }, 360);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div
      ref={wrapRef}
      className="p-2.5 rounded-xl bg-[#161b27] border border-[#262f44] hover:border-[#354361] transition-colors space-y-2 relative"
    >
      {/* Top Row: Stop # + Inline Search Input + GPS + Reorder + Delete */}
      <div className="flex items-center gap-1.5">
        <span
          className="w-5 h-5 rounded-full shrink-0 border border-white/60 text-[10px] font-bold text-white flex items-center justify-center"
          style={{ backgroundColor: pin.color }}
        >
          {index + 1}
        </span>

        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={query}
            onFocus={() => {
              if (results.length > 0) setOpen(true);
            }}
            onChange={(e) => {
              const val = e.target.value;
              userTypingRef.current = true;
              setQuery(val);
              onChange(pin.id, { label: val });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                userTypingRef.current = true;
                runSearch(query);
              } else if (e.key === "Escape") {
                setOpen(false);
                userTypingRef.current = false;
              }
            }}
            placeholder={`Search Point ${index + 1} location...`}
            className="w-full bg-[#0b0f18] border border-[#2d3852] focus:border-[#38bdf8] rounded-md pl-2 pr-12 py-1 text-xs font-medium text-white outline-none"
          />

          {/* Inline Search + GPS triggers inside the box */}
          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => runSearch(query)}
              title={`Search location for Point ${index + 1}`}
              className="p-0.5 rounded text-[#7f8ba8] hover:text-[#38bdf8] cursor-pointer"
            >
              {loading ? <Loader2 className="w-3 h-3 animate-spin text-[#38bdf8]" /> : <Search className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={() => onUseGpsForPoint(pin.id)}
              disabled={gpsLoading}
              title={`Use current GPS location for Point ${index + 1}`}
              className="p-0.5 rounded text-[#34d399] hover:text-[#6ee7b7] cursor-pointer disabled:opacity-50"
            >
              {gpsLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <LocateFixed className="w-3 h-3" />}
            </button>
          </div>

          {/* Inline Live Search Dropdown */}
          {open && (results.length > 0 || errorMsg) && (
            <div className="absolute left-0 right-0 top-full mt-1 rounded-lg bg-[#0d121d] border border-[#34486b] shadow-2xl max-h-44 overflow-y-auto z-40">
              {errorMsg && results.length === 0 ? (
                <div className="px-2.5 py-2 text-[10.5px] text-[#94a3b8]">{errorMsg}</div>
              ) : (
                results.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      userTypingRef.current = false;
                      setQuery(item.name);
                      setOpen(false);
                      onSelectLocation(pin.id, item);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-[#1a2940] border-b border-[#1c2538] last:border-b-0 cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold text-white truncate">{item.name}</div>
                    <div className="text-[9.5px] text-[#8390ab] truncate">{item.displayName}</div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <button
          onClick={() => onMove(index, -1)}
          disabled={index === 0}
          className="p-0.5 text-[#7d87a0] hover:text-white disabled:opacity-25 cursor-pointer"
          title="Move earlier"
        >
          <ArrowUp className="w-3 h-3" />
        </button>
        <button
          onClick={() => onMove(index, 1)}
          disabled={index === total - 1}
          className="p-0.5 text-[#7d87a0] hover:text-white disabled:opacity-25 cursor-pointer"
          title="Move later"
        >
          <ArrowDown className="w-3 h-3" />
        </button>
        <button
          onClick={() => onRemove(pin.id)}
          className="p-0.5 text-[#7d87a0] hover:text-[#f87171] cursor-pointer"
          title="Remove point"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Subtitle / Details */}
      <input
        type="text"
        value={pin.detail}
        onChange={(e) => onChange(pin.id, { detail: e.target.value })}
        placeholder="Subtitle or place details"
        className="w-full bg-[#0c1018] border border-[#242c40] rounded px-2 py-1 text-[10.5px] text-[#cbd5e1] outline-none focus:border-[#38bdf8]"
      />

      {/* Style, Photo & Color Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <select
            value={pin.style}
            onChange={(e) => onChange(pin.id, { style: e.target.value as PinIconStyle })}
            className="bg-[#0c1018] border border-[#242c40] rounded px-1.5 py-0.5 text-[10px] text-[#cbd5e1] outline-none"
          >
            <option value="pin">Map Pin</option>
            <option value="alert">Incident Alert</option>
            <option value="target">Radar Target</option>
            <option value="dot">Pulse Dot</option>
            <option value="camera">Camera Spot</option>
          </select>
          <div className="flex items-center gap-1">
            {colors.slice(0, 6).map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => onChange(pin.id, { color: col })}
                className={`w-3 h-3 rounded-full cursor-pointer ${
                  pin.color === col ? "ring-1.5 ring-white ring-offset-1 ring-offset-[#161b27]" : ""
                }`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onUploadPhoto(pin.id)}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1f293b] hover:bg-[#2a3850] text-[9.5px] font-medium text-[#cbd5e1] cursor-pointer shrink-0"
        >
          <ImagePlus className="w-3 h-3 text-[#38bdf8]" />
          {pin.photoUrl ? "Photo ✓" : "Photo"}
        </button>
      </div>

      {nextDistanceLabel && (
        <div className="pt-1 border-t border-[#20293d] flex items-center justify-between text-[10px] text-[#8d98b0]">
          <span>To Point {index + 2}</span>
          <span className="font-mono font-bold text-[#7dd3fc]">{nextDistanceLabel}</span>
        </div>
      )}
    </div>
  );
}
