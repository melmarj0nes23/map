import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Compass,
  ExternalLink,
  HardHat,
  HeartPulse,
  MapPin,
  Navigation,
  School,
  Search,
  ShieldAlert,
} from 'lucide-react';
import Layout from '../components/layout/Layout';
import AlcalaInteractiveMap, {
  type AlcalaMapDataset,
  googleMapsUrl,
  streetViewUrl,
} from '../components/AlcalaInteractiveMap';
import { BARANGAYS_DATA } from '../data/municipalInfo';

const FACILITY_CATEGORIES = [
  { id: 'all', label: 'All Facilities' },
  { id: 'barangay_hall', label: 'Barangay Halls' },
  { id: 'school', label: 'Schools' },
  { id: 'health', label: 'Health & Pharmacy' },
  { id: 'safety', label: 'Police & Fire' },
  { id: 'civic', label: 'Markets & Civic' },
  { id: 'bridge', label: 'Bridges' },
] as const;

export default function MapPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [dataset, setDataset] = useState<AlcalaMapDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedBarangay, setSelectedBarangay] = useState<string>(
    searchParams.get('barangay') || 'All'
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    label?: string;
    zoom?: number;
  } | null>(null);

  const activeTab = useMemo(() => {
    if (pathname.startsWith('/facilities')) return 'facilities';
    if (pathname.startsWith('/projects')) return 'projects';
    if (pathname.startsWith('/barangays')) return 'barangays';
    return 'map';
  }, [pathname]);

  useEffect(() => {
    fetch('/data/alcala-map-data.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: AlcalaMapDataset) => {
        setDataset(data);
        const paramBrgy = searchParams.get('barangay');
        if (paramBrgy) {
          const found = data.barangays.find(
            (b) => b.name.toLowerCase() === paramBrgy.toLowerCase()
          );
          if (found) {
            setSelectedBarangay(found.name);
            setFocusTarget({ lat: found.lat, lng: found.lng, label: found.name, zoom: 15 });
          }
        }
      })
      .catch((err) => setLoadError(err.message || 'Failed to load map data.'));
  }, [searchParams]);

  const filteredFacilities = useMemo(() => {
    if (!dataset) return [];
    const q = query.trim().toLowerCase();
    return dataset.facilities.filter((f) => {
      if (selectedCategory !== 'all' && f.category !== selectedCategory) return false;
      if (selectedBarangay !== 'All' && f.barangay !== selectedBarangay) return false;
      if (q && !`${f.name} ${f.barangay || ''} ${f.osmType}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [dataset, selectedCategory, selectedBarangay, query]);

  const filteredProjects = useMemo(() => {
    if (!dataset) return [];
    const q = query.trim().toLowerCase();
    return dataset.projects.filter((p) => {
      if (selectedBarangay !== 'All' && p.barangay !== selectedBarangay) return false;
      if (
        q &&
        !`${p.name} ${p.barangay} ${p.agency} ${p.code}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [dataset, selectedBarangay, query]);

  const facilityCounts = useMemo(() => {
    const counts: Record<string, number> = {
      school: 0,
      barangay_hall: 0,
      health: 0,
      safety: 0,
      civic: 0,
      bridge: 0,
    };
    if (!dataset) return counts;
    for (const f of dataset.facilities) {
      counts[f.category] = (counts[f.category] || 0) + 1;
    }
    return counts;
  }, [dataset]);

  const handleFocusOnMap = (lat: number, lng: number, label: string, zoom = 17) => {
    setFocusTarget({ lat, lng, label, zoom });
    if (activeTab !== 'map') {
      navigate('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <Layout breadcrumbs={[{ label: 'Civic & Infrastructure Map' }]}>
      <section className="pt-3 pb-12">
        <div className="container">
          {/* Header Banner */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8 mb-6 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#26489A] bg-blue-50 px-3 py-1 rounded-full mb-3">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Alcala Civic &amp; Infrastructure Map</span>
                </div>
                <h1 className="text-2xl md:text-3xl font-extrabold text-[#0f2342] tracking-tight mb-2">
                  Public Facilities &amp; Budget Project Map
                </h1>
                <p className="text-slate-600 text-sm md:text-base max-w-3xl">
                  Explore verified OpenStreetMap public facilities across all 21 barangays of Alcala,
                  Pangasinan, overlaid with DPWH &amp; GAA infrastructure projects. Use{' '}
                  <strong>Satellite</strong> or <strong>Google Street View</strong> to verify
                  on-the-ground conditions.
                </p>
              </div>
              {dataset && (
                <div className="shrink-0">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-extrabold font-mono text-[#0f2342]">
                        {dataset.facilities.length}
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                        OSM Facilities
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-extrabold font-mono text-[#d97706]">
                        {dataset.projects.filter((p) => p.sourceType === 'GAA').length}
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                        GAA Projects
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-extrabold font-mono text-[#ea580c]">
                        {dataset.projects.filter((p) => p.sourceType === 'DPWH').length}
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                        DPWH Contracts
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-extrabold font-mono text-[#26489A]">21</span>
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                        Barangays
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {dataset && (
              <div className="mt-4 pt-3.5 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                <div className="font-bold uppercase tracking-wider text-[11px] text-slate-400">
                  Mapped Breakdown:
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  {[
                    { id: 'school', label: 'Schools' },
                    { id: 'barangay_hall', label: 'Barangay Halls' },
                    { id: 'health', label: 'Health & Pharmacy' },
                    { id: 'safety', label: 'Police & Fire' },
                    { id: 'civic', label: 'Markets & Civic' },
                    { id: 'bridge', label: 'Bridges' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setSelectedCategory((prev) => (prev === item.id ? 'all' : item.id))
                      }
                      className={`inline-flex items-center gap-1.5 hover:text-[#26489A] transition-colors ${
                        selectedCategory === item.id ? 'font-bold text-[#26489A] underline' : ''
                      }`}
                    >
                      <span>{item.label}:</span>
                      <strong className="font-mono text-[#0f2342]">
                        {facilityCounts[item.id] ?? 0}
                      </strong>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Filter Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center gap-2.5">
              <div className="relative flex-1 md:max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search school, barangay hall, or project..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#26489A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 md:flex md:items-center">
                <select
                  aria-label="Filter by Barangay"
                  value={selectedBarangay}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedBarangay(val);
                    if (val !== 'All' && dataset) {
                      const brgy = dataset.barangays.find((b) => b.name === val);
                      if (brgy) setFocusTarget({ lat: brgy.lat, lng: brgy.lng, zoom: 15 });
                    } else if (dataset) {
                      setFocusTarget({
                        lat: dataset.center.lat,
                        lng: dataset.center.lng,
                        zoom: 13,
                      });
                    }
                  }}
                  className="w-full md:w-auto px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-800 font-medium"
                >
                  <option value="All">All 21 Barangays</option>
                  {BARANGAYS_DATA.map((b) => (
                    <option key={b.psgcCode} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Facility Category"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full md:w-auto px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-800 font-medium"
                >
                  {FACILITY_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {loadError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-6 text-sm">
              Failed to load Alcala map data: {loadError}
            </div>
          )}

          {!dataset && !loadError && (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 text-sm">
              Loading Alcala OpenStreetMap &amp; infrastructure data...
            </div>
          )}

          {dataset && activeTab === 'map' && (
            <div className="space-y-6">
              <AlcalaInteractiveMap
                dataset={dataset}
                facilities={filteredFacilities}
                projects={filteredProjects}
                focusTarget={focusTarget}
              />

              {/* Legend & Street View Disclaimer */}
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs md:text-sm text-amber-950 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <strong>Street View Verification Note:</strong> Projects tagged{' '}
                  <span className="font-semibold text-emerald-700">Exact Landmark</span> pin
                  directly to a mapped school or facility. Projects tagged{' '}
                  <span className="font-semibold text-amber-800">Approximate Barangay Area</span>{' '}
                  pin to the barangay center. Always check the capture date inside Google Street
                  View or switch to <strong>Satellite</strong> for newer construction.
                </div>
                <span className="text-[11px] text-amber-800 shrink-0">
                  Synced {new Date(dataset.syncedAt).toLocaleDateString('en-PH')}
                </span>
              </div>
            </div>
          )}

          {dataset && activeTab === 'facilities' && (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Facility</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Barangay</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredFacilities.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#0f2342]">{f.name}</div>
                          {f.address && (
                            <div className="text-xs text-slate-500 mt-0.5">{f.address}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#26489A] bg-blue-50 px-2.5 py-1 rounded-full">
                            {f.category === 'school' && <School className="w-3 h-3" />}
                            {f.category === 'health' && <HeartPulse className="w-3 h-3" />}
                            {f.category === 'safety' && <ShieldAlert className="w-3 h-3" />}
                            {f.category !== 'school' &&
                              f.category !== 'health' &&
                              f.category !== 'safety' && <Building2 className="w-3 h-3" />}
                            {f.category.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-700">
                          {f.barangay ? `Brgy. ${f.barangay}` : '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFocusOnMap(f.lat, f.lng, f.name)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#26489A] hover:bg-[#1e3a7a] text-white text-xs font-semibold"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              Map
                            </button>
                            <a
                              href={streetViewUrl(f.lat, f.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0f2342] text-xs font-semibold"
                            >
                              Street View ↗
                            </a>
                            <a
                              href={f.osmUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[#26489A] hover:underline text-xs font-semibold"
                              title="View OpenStreetMap source"
                            >
                              OSM ↗
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredFacilities.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-10 text-center text-slate-500 text-sm">
                          No mapped facilities match your current filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {dataset && activeTab === 'projects' && (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Source</th>
                      <th className="py-3 px-4">Project &amp; Agency</th>
                      <th className="py-3 px-4">Barangay</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Pin Precision</th>
                      <th className="py-3 px-4 text-right">Verify</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProjects.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap align-top">
                          <span
                            className={`inline-block text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                              p.sourceType === 'DPWH'
                                ? 'bg-orange-100 text-orange-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {p.sourceType}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-1">{p.fiscalLabel}</div>
                        </td>
                        <td className="py-3 px-4 align-top max-w-md">
                          <div className="font-bold text-[#0f2342] leading-snug">{p.name}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{p.agency}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap align-top text-xs font-medium text-slate-700">
                          {p.barangay}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap align-top font-mono text-xs font-semibold text-slate-800">
                          {p.amountPhp
                            ? `₱${Number(p.amountPhp).toLocaleString('en-PH', {
                                maximumFractionDigits: 0,
                              })}`
                            : p.statusLabel}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap align-top">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              p.matchPrecision === 'Exact Landmark'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {p.matchPrecision}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap align-top text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFocusOnMap(p.lat, p.lng, p.name, 16)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#26489A] hover:bg-[#1e3a7a] text-white text-xs font-semibold"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              Map
                            </button>
                            <a
                              href={streetViewUrl(p.lat, p.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0f2342] text-xs font-semibold"
                            >
                              Street View ↗
                            </a>
                            <a
                              href={googleMapsUrl(p.lat, p.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[#26489A] hover:underline text-xs font-semibold"
                            >
                              Satellite ↗
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredProjects.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                          No GAA or DPWH projects match your current filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {dataset && activeTab === 'barangays' && (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Barangay</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4 text-right">Pop. (2020)</th>
                      <th className="py-3 px-4 text-right">Facilities</th>
                      <th className="py-3 px-4 text-right">Projects</th>
                      <th className="py-3 px-4">Contact</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {BARANGAYS_DATA.map((b) => {
                      const geo = dataset.barangays.find((g) => g.name === b.name);
                      const facCount = dataset.facilities.filter((f) => f.barangay === b.name).length;
                      const projCount = dataset.projects.filter((p) => p.barangay === b.name).length;

                      return (
                        <tr key={b.psgcCode} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-bold text-[#0f2342]">Brgy. {b.name}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              PSGC {b.psgcCode}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#26489A]">
                              {b.classification}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-right font-mono text-xs text-slate-700">
                            {b.population2020.toLocaleString('en-PH')}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-right font-mono text-xs font-semibold text-slate-800">
                            {facCount}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-right font-mono text-xs font-semibold text-[#ea580c]">
                            {projCount}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-600">
                            {(b.phones ?? []).join(', ') || 'N/A'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-right">
                            {geo && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedBarangay(b.name);
                                    handleFocusOnMap(geo.lat, geo.lng, b.name, 15);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#26489A] text-white text-xs font-semibold"
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                  Map
                                </button>
                                <a
                                  href={streetViewUrl(geo.lat, geo.lng)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-[#0f2342] text-xs font-semibold"
                                >
                                  Street View ↗
                                </a>
                                <a
                                  href="https://budget.betteralcala.org/tracker"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[#26489A] text-xs font-semibold"
                                >
                                  Budget ↗
                                </a>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </section>
    </Layout>
  );
}
