import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

export interface MapFacility {
  id: string;
  name: string;
  category: 'barangay_hall' | 'school' | 'health' | 'safety' | 'bridge' | 'civic';
  lat: number;
  lng: number;
  barangay: string | null;
  address: string | null;
  osmUrl: string;
  osmType: string;
}

export interface MapProject {
  id: string;
  sourceType: 'DPWH' | 'GAA';
  code: string;
  name: string;
  agency: string;
  amountPhp: number | null;
  fiscalLabel: string;
  statusLabel: string;
  documentUrl: string;
  lat: number;
  lng: number;
  barangay: string;
  matchPrecision: 'Exact Landmark' | 'Approximate Barangay Area' | 'Municipal-Wide';
  matchedFacility: string | null;
}

export interface MapBarangay {
  name: string;
  lat: number;
  lng: number;
  source: string;
  osmUrl: string;
}

export interface AlcalaMapDataset {
  syncedAt: string;
  attribution: string;
  center: { lat: number; lng: number };
  boundary: [number, number][];
  barangays: MapBarangay[];
  facilities: MapFacility[];
  projects: MapProject[];
}

export function streetViewUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
}

export function googleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

const CATEGORY_COLORS: Record<string, string> = {
  barangay_hall: '#26489A',
  school: '#0284c7',
  health: '#059669',
  safety: '#dc2626',
  bridge: '#7c3aed',
  civic: '#0f2342',
  DPWH: '#ea580c',
  GAA: '#d97706',
};

const CATEGORY_LABELS: Record<string, string> = {
  barangay_hall: 'Barangay Hall / Plaza',
  school: 'Public / Private School',
  health: 'Health Unit / Pharmacy',
  safety: 'Police / Fire / Rescue',
  bridge: 'Bridge / Road Landmark',
  civic: 'Municipal / Market / Gov',
  DPWH: 'DPWH Contract',
  GAA: 'GAA National Project',
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface AlcalaInteractiveMapProps {
  dataset: AlcalaMapDataset;
  facilities: MapFacility[];
  projects: MapProject[];
  focusTarget: { lat: number; lng: number; label?: string; zoom?: number } | null;
}

export default function AlcalaInteractiveMap({
  dataset,
  facilities,
  projects,
  focusTarget,
}: AlcalaInteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const [basemap, setBasemap] = useState<'street' | 'satellite'>('street');

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [dataset.center.lat, dataset.center.lng],
      zoom: 13,
      zoomControl: true,
    });

    const streetLayer = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }
    ).addTo(map);

    tileRef.current = streetLayer;

    if (dataset.boundary.length > 2) {
      L.polygon(dataset.boundary, {
        color: '#26489A',
        weight: 2,
        opacity: 0.75,
        fillColor: '#26489A',
        fillOpacity: 0.04,
      }).addTo(map);
    }

    layersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
      tileRef.current = null;
    };
  }, [dataset.boundary, dataset.center.lat, dataset.center.lng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }

    const nextTile =
      basemap === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            {
              attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
              maxZoom: 19,
            }
          )
        : L.tileLayer(
            'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
            {
              attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
              maxZoom: 19,
            }
          );

    nextTile.addTo(map);
    tileRef.current = nextTile;
  }, [basemap]);

  useEffect(() => {
    const group = layersRef.current;
    if (!group) return;
    group.clearLayers();

    for (const f of facilities) {
      const color = CATEGORY_COLORS[f.category] || '#26489A';
      const marker = L.circleMarker([f.lat, f.lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
      });

      const brgyLine = f.barangay ? `<div style="font-size:12px;color:#475569;margin-top:2px;">Barangay ${escapeHtml(f.barangay)}</div>` : '';
      const popupHtml = `
        <div style="min-width:220px;font-family:Inter,sans-serif;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:${color};letter-spacing:0.04em;">
            ${escapeHtml(CATEGORY_LABELS[f.category] || f.category)}
          </div>
          <div style="font-size:14px;font-weight:700;color:#0f2342;margin-top:2px;">
            ${escapeHtml(f.name)}
          </div>
          ${brgyLine}
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
            <a href="${streetViewUrl(f.lat, f.lng)}" target="_blank" rel="noopener noreferrer"
              style="display:inline-flex;align-items:center;gap:4px;background:#0f2342;color:#fff;padding:5px 9px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;">
              Street View ↗
            </a>
            <a href="${googleMapsUrl(f.lat, f.lng)}" target="_blank" rel="noopener noreferrer"
              style="display:inline-flex;align-items:center;gap:4px;background:#f1f5f9;color:#0f2342;padding:5px 9px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;">
              Google Maps ↗
            </a>
            <a href="${escapeHtml(f.osmUrl)}" target="_blank" rel="noopener noreferrer"
              style="display:inline-flex;align-items:center;gap:4px;background:#f1f5f9;color:#475569;padding:5px 9px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;">
              OSM Source ↗
            </a>
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.addTo(group);
    }

    // Offset stacked project pins slightly if multiple share the same barangay center
    const seenCoords = new Map<string, number>();

    for (const p of projects) {
      const key = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
      const idx = seenCoords.get(key) || 0;
      seenCoords.set(key, idx + 1);

      const angle = idx * 0.85;
      const offset = idx === 0 ? 0 : 0.00035 * (1 + Math.floor(idx / 6));
      const lat = p.lat + Math.sin(angle) * offset;
      const lng = p.lng + Math.cos(angle) * offset;

      const color = CATEGORY_COLORS[p.sourceType] || '#ea580c';
      const marker = L.circleMarker([lat, lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      const precisionColor = p.matchPrecision === 'Exact Landmark' ? '#059669' : '#b45309';
      const precisionBg = p.matchPrecision === 'Exact Landmark' ? '#ecfdf5' : '#fffbeb';
      const amountText = p.amountPhp
        ? `₱${Number(p.amountPhp).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`
        : p.statusLabel;

      const popupHtml = `
        <div style="min-width:240px;font-family:Inter,sans-serif;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span style="font-size:11px;font-weight:700;text-transform:uppercase;color:${color};">
              ${escapeHtml(p.sourceType)} · ${escapeHtml(p.fiscalLabel)}
            </span>
            <span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:999px;background:${precisionBg};color:${precisionColor};">
              ${escapeHtml(p.matchPrecision)}
            </span>
          </div>
          <div style="font-size:13px;font-weight:700;color:#0f2342;margin-top:4px;line-height:1.35;">
            ${escapeHtml(p.name)}
          </div>
          <div style="font-size:12px;color:#475569;margin-top:4px;">
            <strong>${escapeHtml(amountText)}</strong> · Brgy. ${escapeHtml(p.barangay)}
          </div>
          <div style="font-size:11px;color:#64748b;margin-top:2px;">
            ${escapeHtml(p.agency)}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
            <a href="${streetViewUrl(lat, lng)}" target="_blank" rel="noopener noreferrer"
              style="display:inline-flex;align-items:center;gap:4px;background:#0f2342;color:#fff;padding:5px 9px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;">
              Check Street View ↗
            </a>
            <a href="${googleMapsUrl(lat, lng)}" target="_blank" rel="noopener noreferrer"
              style="display:inline-flex;align-items:center;gap:4px;background:#f1f5f9;color:#0f2342;padding:5px 9px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;">
              Satellite / Maps ↗
            </a>
            <a href="https://budget.betteralcala.org/transparency" target="_blank" rel="noopener noreferrer"
              style="display:inline-flex;align-items:center;gap:4px;background:#eff6ff;color:#1d4ed8;padding:5px 9px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;">
              Budget Details ↗
            </a>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.addTo(group);
    }
  }, [facilities, projects]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom ?? 16, {
      duration: 0.7,
    });
  }, [focusTarget]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-slate-100">
      <div className="absolute top-3 right-3 z-[400] flex items-center gap-1.5 bg-white/95 backdrop-blur px-1.5 py-1.5 rounded-xl border border-slate-200 shadow-sm">
        <button
          type="button"
          onClick={() => setBasemap('street')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            basemap === 'street'
              ? 'bg-[#0f2342] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Street Map
        </button>
        <button
          type="button"
          onClick={() => setBasemap('satellite')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            basemap === 'satellite'
              ? 'bg-[#0f2342] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Satellite
        </button>
      </div>

      <div ref={containerRef} className="w-full h-[520px] md:h-[600px]" />
    </div>
  );
}
