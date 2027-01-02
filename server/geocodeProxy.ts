import type { Request, Response } from "express";

export interface GeocodeResult {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  district: string;
  country: string;
  countryCode?: string;
  type: string;
  boundingBox?: [number, number, number, number]; // [south, north, west, east]
}

export interface BoundaryResult {
  id: string;
  name: string;
  displayName: string;
  countryCode?: string;
  flagUrl?: string;
  center: { lat: number; lng: number };
  boundingBox?: [number, number, number, number];
  /** Array of outer polygon rings in {lat, lng} coordinates (capped for smooth 60fps canvas rendering) */
  rings: Array<Array<{ lat: number; lng: number }>>;
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE = 180;
const searchCache = new Map<string, CacheEntry<GeocodeResult[]>>();
const boundaryCache = new Map<string, CacheEntry<BoundaryResult>>();

function pruneCache<T>(map: Map<string, CacheEntry<T>>) {
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    if (now > v.expiresAt) map.delete(k);
  }
  while (map.size >= MAX_CACHE) {
    const oldest = map.keys().next().value;
    if (!oldest) break;
    map.delete(oldest);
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
  country_code?: string;
}

interface NominatimGeoJSON {
  type: "Polygon" | "MultiPolygon" | "Point" | "LineString";
  coordinates: unknown;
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
  geojson?: NominatimGeoJSON;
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
  const countryCode = addr.country_code ? addr.country_code.toLowerCase() : undefined;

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
    countryCode,
    type: item.type || item.class || "place",
    boundingBox,
  };
}

/** Downsample a polygon ring evenly so canvas rendering stays ultra-smooth (60fps) */
function simplifyRing(rawRing: unknown, maxPoints = 220): Array<{ lat: number; lng: number }> {
  if (!Array.isArray(rawRing)) return [];
  const valid: Array<{ lat: number; lng: number }> = [];
  for (const pt of rawRing) {
    if (Array.isArray(pt) && pt.length >= 2) {
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        valid.push({ lat, lng });
      }
    }
  }
  if (valid.length <= maxPoints) return valid;
  const step = valid.length / maxPoints;
  const out: Array<{ lat: number; lng: number }> = [];
  for (let i = 0; i < maxPoints; i += 1) {
    out.push(valid[Math.floor(i * step)]);
  }
  return out;
}

function extractPolygonRings(geojson?: NominatimGeoJSON): Array<Array<{ lat: number; lng: number }>> {
  if (!geojson) return [];
  const rawRings: Array<Array<{ lat: number; lng: number }>> = [];

  if (geojson.type === "Polygon" && Array.isArray(geojson.coordinates)) {
    const outer = simplifyRing(geojson.coordinates[0], 260);
    if (outer.length >= 3) rawRings.push(outer);
  } else if (geojson.type === "MultiPolygon" && Array.isArray(geojson.coordinates)) {
    // Sort sub-polygons by vertex count descending and keep top 6 biggest landmasses/islands
    const candidates: Array<Array<{ lat: number; lng: number }>> = [];
    for (const poly of geojson.coordinates) {
      if (Array.isArray(poly) && Array.isArray(poly[0])) {
        const ring = poly[0];
        if (ring.length >= 4) {
          candidates.push(simplifyRing(ring, 180));
        }
      }
    }
    candidates.sort((a, b) => b.length - a.length);
    for (const c of candidates.slice(0, 6)) {
      if (c.length >= 3) rawRings.push(c);
    }
  }

  return rawRings;
}

export async function handleGeocodeSearch(req: Request, res: Response) {
  const rawQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (rawQuery.length < 2 || rawQuery.length > 140) {
    res.status(400).json({ error: "Please enter a place name between 2 and 140 characters." });
    return;
  }

  const cacheKey = `q:${rawQuery.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    res.json({ results: cached.value });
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

    pruneCache(searchCache);
    searchCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: results });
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
  const cached = searchCache.get(key);
  if (cached && Date.now() < cached.expiresAt && cached.value[0]) {
    res.json({ result: cached.value[0] });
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

    pruneCache(searchCache);
    searchCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: [mapped] });
    res.json({ result: mapped });
  } catch {
    res.status(502).json({ error: "Reverse geocoding failed." });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch exact real-world GeoJSON boundary polygon for any country, province, district, or zone
 * using OpenStreetMap Nominatim (polygon_geojson=1 with lightweight simplification).
 */
export async function handleGeocodeBoundary(req: Request, res: Response) {
  const rawQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (rawQuery.length < 2 || rawQuery.length > 140) {
    res.status(400).json({ error: "Please enter a country, province, or district name." });
    return;
  }

  const cacheKey = `b:${rawQuery.toLowerCase()}`;
  const cached = boundaryCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    res.json({ boundary: cached.value });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", rawQuery);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("polygon_geojson", "1");
    url.searchParams.set("polygon_threshold", "0.01");
    url.searchParams.set("limit", "4");
    url.searchParams.set("accept-language", "en");

    const upstream = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "User-Agent": "DrishyaCut-LocationStudio/1.0 (https://drishyacut.app)",
        Accept: "application/json",
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      res.status(502).json({ error: "Boundary lookup service is temporarily unavailable." });
      return;
    }

    const raw = (await upstream.json()) as unknown;
    const list = Array.isArray(raw) ? (raw as NominatimItem[]) : [];

    // Prefer first item with an actual Polygon / MultiPolygon geometry
    let chosen: NominatimItem | undefined;
    let rings: Array<Array<{ lat: number; lng: number }>> = [];
    for (const item of list) {
      const r = extractPolygonRings(item.geojson);
      if (r.length > 0) {
        chosen = item;
        rings = r;
        break;
      }
    }

    if (!chosen || rings.length === 0) {
      res.status(404).json({ error: "No boundary polygon found for that region. Try a country or district name." });
      return;
    }

    const mapped = mapNominatimItem(chosen, 0);
    if (!mapped) {
      res.status(404).json({ error: "Invalid boundary metadata returned." });
      return;
    }

    // Only emit flag URL when it matches a strict 2-letter ISO code
    const validCc =
      mapped.countryCode && /^[a-z]{2}$/.test(mapped.countryCode) ? mapped.countryCode : undefined;
    const flagUrl = validCc ? `https://flagcdn.com/w640/${validCc}.png` : undefined;

    const boundary: BoundaryResult = {
      id: mapped.id,
      name: mapped.name,
      displayName: mapped.displayName,
      countryCode: validCc,
      flagUrl,
      center: { lat: mapped.lat, lng: mapped.lng },
      boundingBox: mapped.boundingBox,
      rings,
    };

    pruneCache(boundaryCache);
    boundaryCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: boundary });
    res.json({ boundary });
  } catch (err) {
    console.error("Boundary lookup error:", err);
    res.status(502).json({ error: "Could not fetch region boundary right now." });
  } finally {
    clearTimeout(timer);
  }
}
