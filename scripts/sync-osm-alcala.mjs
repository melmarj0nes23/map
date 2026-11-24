import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';

dns.setDefaultResultOrder('ipv4first');

const OUT_PATH = path.resolve(import.meta.dirname, '../public/data/alcala-map-data.json');
const DPWH_PATH = path.resolve(import.meta.dirname, '../public/data/dpwh-projects.json');
const BUDGET_PATH = path.resolve(import.meta.dirname, '../public/data/national-budget-alcala.json');

const MUNICIPAL_CENTER = { lat: 15.8467, lng: 120.5219 };

const ALCALA_BARANGAYS = [
  'Anulid',
  'Atainan',
  'Bersamin',
  'Canarvacanan',
  'Caranglaan',
  'Curareng',
  'Gualsic',
  'Kisikis',
  'Laoac',
  'Macayo',
  'Pindangan Centro',
  'Pindangan East',
  'Pindangan West',
  'Poblacion East',
  'Poblacion West',
  'San Juan',
  'San Nicolas',
  'San Pedro Apartado',
  'San Pedro Ili',
  'San Vicente',
  'Vacante',
];

function pointInRing(lat, lng, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > lng !== yj > lng && lat < ((xj - xi) * (lng - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function stitchRings(ways) {
  const segments = ways.map((w) => w.geometry.map((pt) => [pt.lat, pt.lon]));
  const rings = [];
  while (segments.length > 0) {
    let current = segments.shift();
    let changed = true;
    while (changed && segments.length > 0) {
      changed = false;
      const start = current[0];
      const end = current[current.length - 1];
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const s0 = seg[0];
        const s1 = seg[seg.length - 1];
        const eq = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
        if (eq(end, s0)) {
          current = current.concat(seg.slice(1));
          segments.splice(i, 1);
          changed = true;
          break;
        } else if (eq(end, s1)) {
          current = current.concat([...seg].reverse().slice(1));
          segments.splice(i, 1);
          changed = true;
          break;
        } else if (eq(start, s1)) {
          current = seg.concat(current.slice(1));
          segments.splice(i, 1);
          changed = true;
          break;
        } else if (eq(start, s0)) {
          current = [...seg].reverse().slice(1).concat(current);
          segments.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    rings.push(current);
  }
  return rings;
}

const ALLOWED_PLACES = new Set(['barangay', 'village', 'suburb', 'hamlet']);
const ALLOWED_AMENITIES = new Set([
  'school',
  'college',
  'kindergarten',
  'clinic',
  'hospital',
  'doctors',
  'pharmacy',
  'townhall',
  'police',
  'fire_station',
  'rescue_station',
  'marketplace',
  'community_centre',
]);

function isRelevantElement(tags) {
  if (tags.place && ALLOWED_PLACES.has(tags.place)) return true;
  if (tags.amenity && ALLOWED_AMENITIES.has(tags.amenity)) return true;
  if (tags.office === 'government') return true;
  if (tags.bridge === 'yes' && tags.name) return true;
  return false;
}

function classifyElement(tags) {
  const name = (tags.name || '').trim();
  const lower = name.toLowerCase();
  if (tags.place) return 'barangay';
  if (tags.amenity === 'townhall' || tags.amenity === 'community_centre' || lower.includes('barangay hall')) {
    return 'barangay_hall';
  }
  if (['school', 'college', 'kindergarten'].includes(tags.amenity)) return 'school';
  if (['clinic', 'doctors', 'hospital', 'pharmacy'].includes(tags.amenity)) return 'health';
  if (['police', 'fire_station', 'rescue_station'].includes(tags.amenity)) return 'safety';
  if (tags.bridge === 'yes') return 'bridge';
  if (tags.amenity === 'marketplace' || tags.office === 'government') return 'civic';
  return 'civic';
}

function normalizeName(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findBarangayInText(text) {
  const norm = normalizeName(text);
  // Sort longest-first so "Pindangan Centro" matches before "Pindangan"
  const sorted = [...ALCALA_BARANGAYS].sort((a, b) => b.length - a.length);
  for (const brgy of sorted) {
    if (norm.includes(normalizeName(brgy))) {
      return brgy;
    }
  }
  return null;
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
];

async function fetchOverpass(query) {
  let lastErr;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json',
            'User-Agent': 'BetterAlcalaMap/1.0 (+https://map.betteralcala.org)',
          },
          body: 'data=' + encodeURIComponent(query),
          signal: AbortSignal.timeout(25000),
        });
        const text = await res.text();
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} from ${endpoint}: ${text.slice(0, 120)}`);
        }
        return JSON.parse(text);
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

async function fetchAlcalaBoundary() {
  try {
    const res = await fetch(
      'https://nominatim.openstreetmap.org/search?q=Alcala,Pangasinan,Philippines&format=json&polygon_geojson=1&limit=1',
      {
        headers: { 'User-Agent': 'BetterAlcalaMap/1.0 (+https://map.betteralcala.org)' },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const data = await res.json();
    const geom = data?.[0]?.geojson;
    if (geom?.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
      // GeoJSON is [lng, lat]; convert to [lat, lng] for Leaflet
      return geom.coordinates[0].map(([lng, lat]) => [lat, lng]);
    }
    if (geom?.type === 'MultiPolygon' && Array.isArray(geom.coordinates?.[0]?.[0])) {
      return geom.coordinates[0][0].map(([lng, lat]) => [lat, lng]);
    }
  } catch (err) {
    console.warn('Nominatim boundary fetch failed, using bounding box fallback:', err.message);
  }
  return [];
}

async function fetchViaOsmMapApi() {
  // 4 small tiles covering Alcala, Pangasinan (15.79..15.90, 120.47..120.59)
  const tiles = [
    '120.47,15.79,120.53,15.845',
    '120.53,15.79,120.59,15.845',
    '120.47,15.845,120.53,15.90',
    '120.53,15.845,120.59,15.90',
  ];
  const nodeCoords = new Map();
  const seenIds = new Set();
  const elements = [];

  for (const bbox of tiles) {
    const url = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'BetterAlcalaMap/1.0 (+https://map.betteralcala.org)',
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`OSM 0.6 API HTTP ${res.status} for ${bbox}`);
    const data = await res.json();
    const list = data.elements || [];

    for (const el of list) {
      if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
        nodeCoords.set(el.id, { lat: el.lat, lon: el.lon });
      }
    }

    for (const el of list) {
      const uid = `${el.type}-${el.id}`;
      if (seenIds.has(uid)) continue;
      if (!el.tags || !isRelevantElement(el.tags)) continue;
      seenIds.add(uid);

      if (el.type === 'node') {
        elements.push(el);
      } else if (el.type === 'way' && Array.isArray(el.nodes) && el.nodes.length > 0) {
        let sumLat = 0;
        let sumLon = 0;
        let count = 0;
        for (const nid of el.nodes) {
          const pt = nodeCoords.get(nid);
          if (pt) {
            sumLat += pt.lat;
            sumLon += pt.lon;
            count++;
          }
        }
        if (count > 0) {
          elements.push({
            ...el,
            center: { lat: sumLat / count, lon: sumLon / count },
          });
        }
      }
    }
  }
  return { elements };
}

async function main() {
  console.log('Fetching Alcala, Pangasinan boundary & facilities from OpenStreetMap...');

  const primaryRing = await fetchAlcalaBoundary();
  console.log(
    primaryRing.length > 0
      ? `Loaded Alcala municipal boundary (${primaryRing.length} vertices).`
      : 'Using bounding-box filter (boundary polygon unavailable).'
  );

  const facilitiesQuery = `[out:json][timeout:20];
(
  node["place"](15.80,120.48,15.89,120.58);
  nwr["amenity"](15.80,120.48,15.89,120.58);
  way["bridge"="yes"](15.80,120.48,15.89,120.58);
);
out center tags;`;

  let facData;
  try {
    facData = await fetchOverpass(facilitiesQuery);
  } catch (err) {
    console.warn('Overpass unavailable, falling back to OSM 0.6 Map API:', err.message);
    facData = await fetchViaOsmMapApi();
  }

  const facilities = [];
  const barangayPoints = new Map();

  for (const el of facData.elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (primaryRing.length > 2 && !pointInRing(lat, lng, primaryRing)) continue;

    const tags = el.tags || {};
    if (!isRelevantElement(tags)) continue;
    const name = (tags.name || '').trim();
    if (!name) continue;

    const category = classifyElement(tags);
    const osmUrl = `https://www.openstreetmap.org/${el.type}/${el.id}`;

    if (category === 'barangay') {
      const matchedBrgy = findBarangayInText(name);
      if (matchedBrgy && !barangayPoints.has(matchedBrgy)) {
        barangayPoints.set(matchedBrgy, {
          name: matchedBrgy,
          lat,
          lng,
          source: 'OpenStreetMap',
          osmUrl,
        });
      }
      continue;
    }

    facilities.push({
      id: `${el.type}-${el.id}`,
      name,
      category,
      lat,
      lng,
      barangay: findBarangayInText(name) || findBarangayInText(tags['addr:barangay'] || '') || null,
      address: tags['addr:full'] || tags['addr:street'] || null,
      osmUrl,
      osmType: tags.amenity || tags.office || (tags.bridge ? 'bridge' : 'place'),
    });
  }

  // Fallback for any barangay without a place=village node: use its Barangay Hall / School in facilities
  for (const brgy of ALCALA_BARANGAYS) {
    if (!barangayPoints.has(brgy)) {
      const hall = facilities.find(
        (f) => f.category === 'barangay_hall' && normalizeName(f.name).includes(normalizeName(brgy))
      );
      const school = facilities.find(
        (f) => f.category === 'school' && normalizeName(f.name).includes(normalizeName(brgy))
      );
      const fallback = hall || school;
      if (fallback) {
        barangayPoints.set(brgy, {
          name: brgy,
          lat: fallback.lat,
          lng: fallback.lng,
          source: `OpenStreetMap (${fallback.name})`,
          osmUrl: fallback.osmUrl,
        });
      } else {
        barangayPoints.set(brgy, {
          name: brgy,
          lat: MUNICIPAL_CENTER.lat,
          lng: MUNICIPAL_CENTER.lng,
          source: 'Municipal Center Fallback',
          osmUrl: 'https://www.openstreetmap.org/#map=14/15.8467/120.5219',
        });
      }
    }
  }

  // Ensure Alcala Municipal Hall is always included
  if (!facilities.some((f) => normalizeName(f.name).includes('alcala municipal hall'))) {
    facilities.unshift({
      id: 'alcala-municipal-hall',
      name: 'Alcala Municipal Hall',
      category: 'civic',
      lat: MUNICIPAL_CENTER.lat,
      lng: MUNICIPAL_CENTER.lng,
      barangay: 'Poblacion East',
      address: 'Santo Tomas–Alcala Highway, Poblacion East, Alcala, Pangasinan',
      osmUrl: 'https://www.openstreetmap.org/#map=17/15.8467/120.5219',
      osmType: 'townhall',
    });
  }

  // Match DPWH & GAA Projects to Exact Landmarks or Barangay Centers
  const dpwhJson = fs.existsSync(DPWH_PATH) ? JSON.parse(fs.readFileSync(DPWH_PATH, 'utf8')) : { projects: [] };
  const budgetJson = fs.existsSync(BUDGET_PATH)
    ? JSON.parse(fs.readFileSync(BUDGET_PATH, 'utf8'))
    : { gaaProjects: [] };

  function geocodeProject(name, explicitBarangay) {
    const normName = normalizeName(name);
    // Try exact landmark match (e.g., Elementary School, High School, Barangay Hall)
    const landmark = facilities.find((f) => {
      const fn = normalizeName(f.name);
      return fn.length >= 8 && normName.includes(fn);
    });
    if (landmark) {
      return {
        lat: landmark.lat,
        lng: landmark.lng,
        barangay: explicitBarangay || landmark.barangay || findBarangayInText(name),
        matchPrecision: 'Exact Landmark',
        matchedFacility: landmark.name,
      };
    }

    const brgy = explicitBarangay || findBarangayInText(name);
    if (brgy && barangayPoints.has(brgy)) {
      const pt = barangayPoints.get(brgy);
      return {
        lat: pt.lat,
        lng: pt.lng,
        barangay: brgy,
        matchPrecision: 'Approximate Barangay Area',
        matchedFacility: null,
      };
    }

    return {
      lat: MUNICIPAL_CENTER.lat,
      lng: MUNICIPAL_CENTER.lng,
      barangay: 'Town-Wide / Unspecified',
      matchPrecision: 'Municipal-Wide',
      matchedFacility: null,
    };
  }

  const mappedProjects = [];

  for (const p of dpwhJson.projects || []) {
    const geo = geocodeProject(`${p.name} ${p.location || ''}`, p.barangay);
    mappedProjects.push({
      id: `dpwh-${p.id}`,
      sourceType: 'DPWH',
      code: p.id,
      name: p.name,
      agency: p.implementingAgency || 'DPWH Pangasinan 3rd DEO',
      amountPhp: p.contractCost ?? p.abcAmount ?? null,
      fiscalLabel: p.projectDate || 'DPWH Registry',
      statusLabel: p.statusLabel || 'Verified in DPWH Registry',
      documentUrl: p.documentUrl || 'https://www.dpwh.gov.ph/',
      ...geo,
    });
  }

  for (const g of budgetJson.gaaProjects || []) {
    const years = g.years || {};
    const yearKeys = Object.keys(years).sort();
    const totalPhp = Object.values(years).reduce((s, v) => s + (Number(v) || 0), 0);
    const geo = geocodeProject(g.name, null);
    mappedProjects.push({
      id: `gaa-${g.famKey || g.name.slice(0, 32)}`,
      sourceType: 'GAA',
      code: yearKeys.length > 0 ? `GAA ${yearKeys.join(', ')}` : 'GAA',
      name: g.name,
      agency: g.department || 'National Government',
      amountPhp: totalPhp || null,
      fiscalLabel: yearKeys.length > 0 ? `FY ${yearKeys.join(', ')}` : 'GAA',
      statusLabel: totalPhp ? `₱${(totalPhp / 1_000_000).toFixed(2)}M Enacted` : 'Enacted GAA',
      documentUrl: 'https://budget.betteralcala.org/transparency',
      ...geo,
    });
  }

  const output = {
    syncedAt: new Date().toISOString(),
    attribution: '© OpenStreetMap contributors (ODbL) · PSA PSGC · BetterAlcala Budget',
    center: MUNICIPAL_CENTER,
    boundary: primaryRing,
    barangays: ALCALA_BARANGAYS.map((name) => barangayPoints.get(name)),
    facilities,
    projects: mappedProjects,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2), 'utf8');
  console.log(
    `Saved ${facilities.length} Alcala facilities, ${output.barangays.length} barangays, and ${mappedProjects.length} projects to public/data/alcala-map-data.json`
  );
}

main().catch((err) => {
  console.error('OSM sync failed:', err);
  process.exit(1);
});
