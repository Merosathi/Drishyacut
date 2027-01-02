import type { Request, Response } from "express";

export interface GeocodeResult {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  district: string;
  country: string;
  type: string;
  boundingBox?: [number, number, number, number]; // [south, north, west, east]
}

interface CacheEntry {
  expiresAt: number;
  results: GeocodeResult[];
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE = 150;
const cache = new Map<string, CacheEntry>();

function pruneCache() {
  const now = Date.now();
  for (const [k, v] of cache.entries()) {
    if (now > v.expiresAt) cache.delete(k);
  }
  while (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  suburb?: string;
  county?: string;
  state_district?: string;
  district?: string;
  state?: string;
  region?: string;
  country?: string;
}

interface NominatimItem {
  place_id?: number;
  osm_id?: number;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  type?: string;
  class?: string;
  boundingbox?: string[];
  address?: NominatimAddress;
}

function mapNominatimItem(item: NominatimItem, idx: number): GeocodeResult | null {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const addr = item.address ?? {};
  const primaryName =
    (item.name && item.name.trim()) ||
    addr.city ||
    addr.town ||
    addr.village ||
    addr.municipality ||
    addr.suburb ||
    addr.county ||
    addr.state_district ||
    (item.display_name ? item.display_name.split(",")[0].trim() : "Location");

  const district =
    addr.state_district ||
    addr.district ||
    addr.county ||
    addr.state ||
    addr.region ||
    "";

  const country = addr.country || "";

  let boundingBox: [number, number, number, number] | undefined;
  if (Array.isArray(item.boundingbox) && item.boundingbox.length === 4) {
    const nums = item.boundingbox.map(Number);
    if (nums.every(Number.isFinite)) {
      boundingBox = [nums[0], nums[1], nums[2], nums[3]];
    }
  }

  return {
    id: String(item.place_id ?? item.osm_id ?? `${lat}_${lng}_${idx}`),
    name: primaryName,
    displayName: item.display_name || primaryName,
    lat,
    lng,
    district,
    country,
    type: item.type || item.class || "place",
    boundingBox,
  };
}

export async function handleGeocodeSearch(req: Request, res: Response) {
  const rawQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (rawQuery.length < 2 || rawQuery.length > 140) {
    res.status(400).json({ error: "Please enter a place name between 2 and 140 characters." });
    return;
  }

  const cacheKey = `q:${rawQuery.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    res.json({ results: cached.results });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", rawQuery);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "8");
    url.searchParams.set("accept-language", "en,ne");

    const upstream = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "User-Agent": "DrishyaCut-LocationStudio/1.0 (https://drishyacut.app)",
        Accept: "application/json",
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      res.status(502).json({ error: "Location search service is temporarily unavailable." });
      return;
    }

    const raw = (await upstream.json()) as unknown;
    const list = Array.isArray(raw) ? (raw as NominatimItem[]) : [];
    const results = list
      .map((item, idx) => mapNominatimItem(item, idx))
      .filter((x): x is GeocodeResult => x !== null);

    pruneCache();
    cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, results });
    res.json({ results });
  } catch (err) {
    console.error("Geocode search error:", err);
    res.status(502).json({
      error: "Could not reach location search. Click directly on the map or import your own map.",
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function handleGeocodeReverse(req: Request, res: Response) {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    res.status(400).json({ error: "Invalid latitude or longitude coordinates." });
    return;
  }

  const key = `r:${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = cache.get(key);
  if (cached && Date.now() < cached.expiresAt && cached.results[0]) {
    res.json({ result: cached.results[0] });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("zoom", "12");
    url.searchParams.set("accept-language", "en,ne");

    const upstream = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "User-Agent": "DrishyaCut-LocationStudio/1.0 (https://drishyacut.app)",
        Accept: "application/json",
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      res.status(502).json({ error: "Reverse geocoding unavailable." });
      return;
    }

    const item = (await upstream.json()) as NominatimItem;
    const mapped = mapNominatimItem(item, 0);
    if (!mapped) {
      res.status(404).json({ error: "No place details found for this coordinate." });
      return;
    }

    pruneCache();
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, results: [mapped] });
    res.json({ result: mapped });
  } catch {
    res.status(502).json({ error: "Reverse geocoding failed." });
  } finally {
    clearTimeout(timer);
  }
}
