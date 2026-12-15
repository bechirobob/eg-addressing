'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { Map as LeafletMap, LeafletMouseEvent, Marker, Circle } from 'leaflet';

import { decodeLocationCode, encodeLocationCode } from '../lib/location-code';
import { CLOSE_UP_ZOOM, CodeDrawing, MAP_COLOURS, createBaseMap } from './map-kit';
import { resolveBrowserApiBaseUrl } from './sessionClient';

import { type Locale, useTranslation } from './i18n';

type Province = {
  code: string;
  name: string;
};

type Territory = {
  id: string;
  name: string;
  province?: string;
  province_code?: string;
  type?: string;
  readiness?: string;
  admin_unit_name?: string | null;
  admin_unit_level?: string | null;
  routing_status_label?: string;
  source_label?: string;
  confidence_label?: string;
  geometry_status?: string;
  public_status?: string;
};

type DuplicateHint = { source: string; id: string; label: string; code: string | null; distance_meters: number };

type AddressCodeDetail = {
  code: string;
  country: string;
  province_code: string;
  schema: string;
  latitude: number;
  longitude: number;
  cell_size_meters: number;
  checksum: string;
  is_valid: boolean;
};

type Preview = {
  grid_code: string;
  address_code?: AddressCodeDetail;
  territory_id: string | null;
  territory_name?: string | null;
  latitude: number;
  longitude: number;
  duplicate_hints: DuplicateHint[];
  signage_label: string;
};

type RoadSuggestion = {
  suggested_road_name: string | null;
  suggested_local_area?: string | null;
  suggested_place_name?: string | null;
  display_name?: string | null;
  source: string;
  source_attribution: string;
  distance_meters: number | null;
  confidence: 'none' | 'low' | 'medium' | 'high' | string;
  requires_review: boolean;
  status: 'suggested' | 'unavailable' | string;
};

type SubmissionResult = Preview & {
  id: string;
  status: string;
  address_label: string;
  duplicate_hint: string;
  automation?: {
    process_stage: string;
    next_best_action_label: string;
    quality_score: number;
    citizen_tracking?: {
      tracking_code: string;
      public_next_step: string;
      public_lookup_url: string;
    };
    routing?: {
      assigned: boolean;
      territory_id?: string | null;
      territory_name?: string | null;
      assignment_source?: string | null;
      assignment_confidence?: string | null;
    };
    reasons?: string[];
  };
};

type CitizenGeotagPanelProps = {
  apiBaseUrl: string;
  provinces: Province[];
  territories: Territory[];
};

const DEFAULT_POINT = { latitude: 3.7523, longitude: 8.7741 };

function preferredProvinceCode(provinces: Province[]): string {
  return provinces.find((province) => province.code === 'BN')?.code ?? provinces[0]?.code ?? 'BN';
}

function preferredTerritoryId(territories: Territory[]): string {
  return '';
}

function territoryForPunto(territories: Territory[], latitude: number, longitude: number): string | null {
  return null;
}

function isLocalhostHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

function statusLabel(status: string): string {
  return status.replaceAll('-', ' ');
}

function localizedStatusLabel(status: string): string {
  return status.replaceAll('-', ' ');
}

function readinessLabel(value: string | undefined, locale: Locale): string {
  const labels: Record<string, { en: string; es: string }> = {
    'official-routing': { en: 'Official administrative route', es: 'Ruta administrativa oficial' },
    'intake-routing': { en: 'Intake routing area', es: 'Área local para ingreso' },
    'active-mapping': { en: 'Active mapping', es: 'Cartografía activa' },
    'verification-prep': { en: 'Pending field verification', es: 'Pendiente de verificación de campo' },
    'survey-queue': { en: 'Survey queue', es: 'En cola de levantamiento' },
  };
  if (!value) return locale === 'es' ? 'Pendiente de clasificación' : 'Pending classification';
  return labels[value]?.[locale] ?? localizedStatusLabel(value);
}

function territoryTypeLabel(value: string | undefined, locale: Locale): string {
  const labels: Record<string, { en: string; es: string }> = {
    'official-municipality': { en: 'Municipality / administrative route', es: 'Municipio / ruta administrativa' },
    'map-referenced-local-area': { en: 'Referenced local area', es: 'Área local referenciada' },
    'capital-urban-core': { en: 'Capital urban core', es: 'Núcleo urbano capital' },
    'urban-core': { en: 'Urban core', es: 'Núcleo urbano' },
  };
  return value ? labels[value]?.[locale] ?? localizedStatusLabel(value) : locale === 'es' ? 'Área de enrutamiento' : 'Routing area';
}

function territoryStatusClass(territory?: Territory | null): string {
  if (!territory) return 'warn';
  if (territory.readiness === 'official-routing') return 'ok';
  if (territory.readiness === 'verification-prep' || territory.readiness === 'survey-queue') return 'warn';
  return '';
}

function routingStatusLabel(territory: Territory | null | undefined, locale: Locale): string {
  return readinessLabel(territory?.readiness, locale);
}

function sourceLabel(territory: Territory | null | undefined, locale: Locale): string {
  if (territory?.type === 'official-municipality' && territory.readiness === 'official-routing') {
    return locale === 'es' ? 'Tabla de división administrativa / fuente referenciada por INEGE' : 'Administrative division table / INEGE-referenced source';
  }
  if (territory?.type === 'map-referenced-local-area') {
    return locale === 'es' ? 'Referencia cartográfica/local usada para enrutamiento de ingreso' : 'Map/local reference used for intake routing';
  }
  return locale === 'es' ? 'Registro interno de enrutamiento; confirmar antes de publicación' : 'Internal routing record; confirm before publication';
}

function confidenceLabel(territory: Territory | null | undefined, locale: Locale): string {
  if (territory?.type === 'official-municipality' && territory.readiness === 'official-routing') {
    return locale === 'es' ? 'Unidad administrativa confirmada' : 'Administrative unit confirmed';
  }
  if (territory?.type === 'map-referenced-local-area') {
    return locale === 'es' ? 'Referencia local; requiere confirmación del operador' : 'Local reference; requires operator confirmation';
  }
  return locale === 'es' ? 'Registro interno; confirmar antes de publicación' : 'Internal record; confirm before publication';
}

function geometryLabel(territory: Territory | null | undefined, locale: Locale): string {
  if (territory?.type === 'official-municipality') {
    return locale === 'es' ? 'Área de enrutamiento por nombre administrativo; límite topográfico no adjunto' : 'Name-based administrative routing area; surveyed boundary not attached';
  }
  return locale === 'es' ? 'Registro de enrutamiento; geometría oficial levantada no adjunta' : 'Routing record; official surveyed geometry not attached';
}

function publicStatusLabel(territory: Territory | null | undefined, locale: Locale): string {
  if (territory?.readiness === 'official-routing') {
    return locale === 'es' ? 'Enrutamiento interno hasta verificación del operador y publicación controlada' : 'Internal routing only until operator verification and controlled publication';
  }
  if (territory?.readiness === 'intake-routing') {
    return locale === 'es' ? 'Pendiente de verificación de campo antes de publicación' : 'Pending field verification before publication';
  }
  return locale === 'es' ? 'Estado interno de revisión' : 'Internal review state';
}

function normalizeAreaName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function territoryForMapArea(territories: Territory[], provinceCode: string, areaName?: string | null): string | null {
  if (!areaName) return null;
  const normalizedArea = normalizeAreaName(areaName);
  if (!normalizedArea) return null;
  const exact = territories.find((territory) => territory.province_code === provinceCode && normalizeAreaName(territory.name) === normalizedArea);
  if (exact) return exact.id;
  const contains = territories.find((territory) => {
    if (territory.province_code !== provinceCode) return false;
    const territoryName = normalizeAreaName(territory.name);
    return territoryName.includes(normalizedArea) || normalizedArea.includes(territoryName);
  });
  return contains?.id ?? null;
}

export function CitizenGeotagPanel({ apiBaseUrl, provinces, territories }: CitizenGeotagPanelProps) {
  const { locale, t } = useTranslation();
  const browserApiBaseUrl = resolveBrowserApiBaseUrl(apiBaseUrl);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const accuracyCircleRef = useRef<Circle | null>(null);
  const drawingRef = useRef<CodeDrawing | null>(null);
  const watchRef = useRef<number | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [following, setFollowing] = useState(false);
  const [locationMessage, setLocationMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const receiptRef = useRef<HTMLDivElement | null>(null);
  const [latitude, setLatitude] = useState(DEFAULT_POINT.latitude);
  const [longitude, setLongitude] = useState(DEFAULT_POINT.longitude);
  const [accuracyMeters, setAccuracyMeters] = useState<number | ''>('');
  const [provinceCode, setProvinceCode] = useState(preferredProvinceCode(provinces));
  const [territoryId, setTerritoryId] = useState(preferredTerritoryId(territories));
  const [addressLabel, setAddressLabel] = useState('');
  const [landmark, setLandmark] = useState('');
  const [citizenName, setCitizenName] = useState('');
  const [citizenContact, setCitizenContact] = useState('');
  const [dipLast4, setDipLast4] = useState('');
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [captureMethod, setCaptureMethod] = useState('manual-map-pin');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [roadSuggestion, setRoadSuggestion] = useState<RoadSuggestion | null>(null);
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filteredTerritories = useMemo(
    () => territories.filter((territory) => !provinceCode || territory.province_code === provinceCode),
    [territories, provinceCode],
  );
  const officialRoutingTerritories = useMemo(
    () => filteredTerritories.filter((territory) => territory.readiness === 'official-routing'),
    [filteredTerritories],
  );
  const localReferenceTerritories = useMemo(
    () => filteredTerritories.filter((territory) => territory.readiness !== 'official-routing'),
    [filteredTerritories],
  );
  const selectedTerritory = useMemo(() => territories.find((territory) => territory.id === territoryId), [territories, territoryId]);
  const selectedProvince = useMemo(() => provinces.find((province) => province.code === provinceCode), [provinceCode, provinces]);
  const receiptTrackingCode = result?.automation?.citizen_tracking?.tracking_code ?? result?.id ?? null;

  useEffect(() => {
    const selected = territories.find((territory) => territory.id === territoryId);
    if (selected?.province_code && selected.province_code !== provinceCode) {
      setTerritoryId('');
    }
  }, [provinceCode, territories, territoryId]);

  // The map sits beside the form: tap it or drag the pin to place the point, or follow the phone's
  // GPS. Around the pin it draws the 5 m square the point falls in and that square's 500 m area.
  useEffect(() => {
    let cancelled = false;
    async function setupMap() {
      if (!mapContainerRef.current || mapRef.current) return;
      const L = await import('leaflet');
      if (cancelled || !mapContainerRef.current) return;
      const map = createBaseMap(L, mapContainerRef.current, { interactive: true });
      map.setView([latitude, longitude], 17);
      const accuracyCircle = L.circle([latitude, longitude], {
        radius: 1,
        color: MAP_COLOURS.spot,
        fillColor: MAP_COLOURS.spot,
        fillOpacity: 0,
        opacity: 0,
        weight: 1,
        interactive: false,
      }).addTo(map);
      drawingRef.current = new CodeDrawing(L, map);
      const marker = L.marker([latitude, longitude], {
        draggable: true,
        autoPan: true,
        title: 'Entrance pin. Drag it onto the entrance.',
        alt: 'Entrance pin',
        icon: L.divIcon({ className: 'locator-pin', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
      }).addTo(map);
      marker.on('dragend', () => {
        const at = marker.getLatLng();
        placePin(at.lat, at.lng);
      });
      map.on('click', (event: LeafletMouseEvent) => placePin(event.latlng.lat, event.latlng.lng));
      accuracyCircleRef.current = accuracyCircle;
      markerRef.current = marker;
      mapRef.current = map;
      setMapReady(true);
    }
    void setupMap();
    return () => {
      cancelled = true;
      if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
        accuracyCircleRef.current = null;
        drawingRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    markerRef.current?.setLatLng([latitude, longitude]);
    const ring = accuracyCircleRef.current;
    if (ring) {
      ring.setLatLng([latitude, longitude]);
      const shown = accuracyMeters !== '' && Number(accuracyMeters) > 0;
      ring.setRadius(shown ? Number(accuracyMeters) : 1);
      ring.setStyle(shown ? { opacity: 0.6, fillOpacity: 0.1 } : { opacity: 0, fillOpacity: 0 });
    }
    const drawing = drawingRef.current;
    if (drawing) {
      drawing.clear();
      const code = encodeLocationCode(latitude, longitude);
      const decoded = code ? decodeLocationCode(code) : null;
      if (decoded) {
        drawing.area(decoded, false);
        drawing.spot(decoded, false);
      }
    }
    if (!map.getBounds().pad(-0.15).contains([latitude, longitude])) map.panTo([latitude, longitude]);
  }, [latitude, longitude, accuracyMeters, mapReady]);

  useEffect(() => {
    if (!result) return;
    window.setTimeout(() => receiptRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }, [result]);

  function placePin(lat: number, lng: number) {
    stopFollowing();
    setLatitude(Number(lat.toFixed(7)));
    setLongitude(Number(lng.toFixed(7)));
    setAccuracyMeters('');
    setCaptureMethod('manual-map-pin');
    setRoadSuggestion(null);
    setPreview(null);
    setLocationMessage(null);
  }

  function stopFollowing() {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    setFollowing(false);
    setIsLocating(false);
  }

  // Follows the phone until the person stops it or moves the pin, so the point can be walked onto
  // the entrance. Each reading replaces the point and its accuracy.
  function startFollowing() {
    setLocationMessage(null);
    if (!navigator.geolocation) {
      setLocationMessage({ tone: 'error', text: 'This browser cannot share a location. Tap the map to place the pin instead.' });
      return;
    }
    if (!window.isSecureContext && !isLocalhostHost(window.location.hostname)) {
      setLocationMessage({ tone: 'error', text: 'Your browser is blocking GPS because this link is not secure. Use HTTPS or place the pin on the map.' });
      return;
    }
    setIsLocating(true);
    setFollowing(true);
    let first = true;
    watchRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const capturedLatitude = Number(position.coords.latitude.toFixed(7));
        const capturedLongitude = Number(position.coords.longitude.toFixed(7));
        const accuracy = Math.max(1, Math.round(position.coords.accuracy));
        setLatitude(capturedLatitude);
        setLongitude(capturedLongitude);
        setAccuracyMeters(accuracy);
        setCaptureMethod('browser-gps');
        setRoadSuggestion(null);
        setPreview(null);
        if (first) {
          const matchedTerritory = territoryForPunto(territories, capturedLatitude, capturedLongitude);
          if (matchedTerritory) setTerritoryId(matchedTerritory);
          // Zoom 20 shows the 5 m square around the pin.
          mapRef.current?.setView([capturedLatitude, capturedLongitude], CLOSE_UP_ZOOM);
          setIsLocating(false);
          first = false;
        }
        setLocationMessage({
          tone: 'success',
          text: accuracy <= 5 ? `Your phone places you to within about ${accuracy} m.` : `Your phone places you to within about ${accuracy} m. Stay still at the entrance for a moment; the reading usually narrows.`,
        });
      },
      (failure) => {
        if (failure.code === failure.PERMISSION_DENIED) {
          stopFollowing();
          setLocationMessage({ tone: 'error', text: 'Location is blocked for this site. Allow it in your browser, or place the pin on the map.' });
          return;
        }
        // A lost signal does not end the watch; the next reading replaces this.
        if (first) setLocationMessage({ tone: 'error', text: 'Your location has not come through yet. Try in the open, or place the pin on the map.' });
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  async function handlePreview() {
    setIsPreviewing(true);
    setNotice(null);
    setError(null);
    try {
      const previewResponse = await fetch(`${browserApiBaseUrl}/api/v1/public/geotag/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude, longitude, territory_id: territoryId || null, province_code: provinceCode || null }),
      });
      const payload = (await previewResponse.json()) as Preview | { detail?: string };
      if (!previewResponse.ok) {
        setError('detail' in payload && payload.detail ? payload.detail : 'Unable to preview this point.');
        return;
      }
      setPreview(payload as Preview);
      try {
        const roadSuggestionResponse = await fetch(`${browserApiBaseUrl}/api/v1/public/geotag/road-suggestion`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ latitude, longitude }),
        });
        if (roadSuggestionResponse.ok) {
          const roadPayload = (await roadSuggestionResponse.json()) as RoadSuggestion;
          setRoadSuggestion(roadPayload);
        } else {
          setRoadSuggestion(null);
        }
      } catch {
        setRoadSuggestion(null);
      }
      setNotice(locale === 'es' ? 'Código nacional generado. Revise posibles duplicados y sugerencias antes de enviar.' : 'National address code generated. Review possible duplicates and suggestions before submitting.');
    } catch {
      setError(locale === 'es' ? 'No se puede comprobar este punto en este momento.' : 'Unable to preview this point right now.');
    } finally {
      setIsPreviewing(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    stopFollowing();
    setIsSubmitting(true);
    setNotice(null);
    setError(null);
    const normalizedDipLast4 = dipLast4.trim();
    if (normalizedDipLast4 && !/^\d{4}$/.test(normalizedDipLast4)) {
      setError(locale === 'es' ? 'Los últimos 4 dígitos del D.I.P. deben tener exactamente 4 números. Déjelo en blanco si no desea proporcionarlo ahora.' : 'D.I.P. last 4 must be exactly 4 digits. Leave it blank if you do not want to provide it now.');
      setIsSubmitting(false);
      return;
    }
    if (!privacyAcknowledged) {
      setError(locale === 'es' ? 'Debe confirmar el aviso de privacidad antes de enviar datos personales o técnicos.' : 'You must acknowledge the privacy notice before submitting personal or technical data.');
      setIsSubmitting(false);
      return;
    }
    try {
      const response = await fetch(`${browserApiBaseUrl}/api/v1/public/geotag-submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          territory_id: territoryId || null,
          province_code: provinceCode || null,
          address_label: addressLabel,
          citizen_name: citizenName || null,
          citizen_contact: citizenContact || null,
          dip_last4: normalizedDipLast4 || null,
          landmark,
          latitude,
          longitude,
          accuracy_meters: accuracyMeters === '' ? null : Number(accuracyMeters),
          capture_method: captureMethod,
          suggested_road_name: roadSuggestion?.suggested_road_name ?? null,
          suggested_local_area: roadSuggestion?.suggested_local_area ?? null,
          suggested_place_name: roadSuggestion?.suggested_place_name ?? null,
          map_display_name: roadSuggestion?.display_name ?? null,
          road_suggestion_source: roadSuggestion?.source ?? null,
          road_suggestion_attribution: roadSuggestion?.source_attribution ?? null,
          privacy_notice_acknowledged: privacyAcknowledged,
        }),
      });
      const payload = (await response.json()) as SubmissionResult | { detail?: string };
      if (!response.ok) {
        setError('detail' in payload && payload.detail ? payload.detail : 'Unable to submit the geotag record.');
        return;
      }
      setResult(payload as SubmissionResult);
      setPreview(payload as SubmissionResult);
      setNotice(locale === 'es' ? 'Ubicación enviada para revisión del Gobierno y verificación de campo.' : 'Location submitted for government review and field verification.');
    } catch {
      setError(locale === 'es' ? 'No se puede enviar la ubicación en este momento.' : 'Unable to submit the geotag record right now.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const squareCode = encodeLocationCode(latitude, longitude);
  const square = squareCode ? decodeLocationCode(squareCode) : null;

  return (
    <section className="locator-flow">
      <div className="locator-map-column">
        <div className="locator-map-frame">
          <div className="locator-map" ref={mapContainerRef} role="region" aria-label="Map for placing the entrance pin. Tap the map or drag the pin." />
          <dl className="locator-readout" aria-live="polite">
            <div className="locator-readout-code">
              <dt>Square code</dt>
              <dd>
                {square ? (
                  <>
                    <span className="code-part-region">{square.region}</span>
                    <span className="code-part-dash">-</span>
                    <span className="code-part-area">{square.area}</span>
                    <span className="code-part-dash">-</span>
                    <span className="code-part-spot">{square.spot}</span>
                  </>
                ) : (
                  'Outside the national grid'
                )}
              </dd>
            </div>
            <div>
              <dt>Latitude</dt>
              <dd>{latitude.toFixed(6)}</dd>
            </div>
            <div>
              <dt>Longitude</dt>
              <dd>{longitude.toFixed(6)}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd>{accuracyMeters === '' ? 'Placed by hand' : `± ${accuracyMeters} m`}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="locator-main">
        <form id="citizen-location-form" className="locator-form" onSubmit={handleSubmit}>
          <section className="locator-section" aria-labelledby="locator-entrance-title">
            <h2 id="locator-entrance-title">Mark the entrance</h2>
            <p className="locator-section-copy">{t('geotagStep1Copy')}</p>
            <div className="locator-locate">
              <button className={following ? 'secondary-action' : 'primary-action location-action'} type="button" aria-pressed={following} onClick={() => (following ? stopFollowing() : startFollowing())}>
                {following ? (isLocating ? 'Getting your location…' : 'Stop following me') : t('useMyCurrentLocation')}
              </button>
              <span className="locator-locate-hint">{following ? 'The pin follows your phone. Stop when it sits on the entrance.' : 'Or tap the map, or drag the pin.'}</span>
            </div>
            {locationMessage ? (
              <p className={`form-notice ${locationMessage.tone}`} role={locationMessage.tone === 'error' ? 'alert' : 'status'}>
                {locationMessage.text}
              </p>
            ) : null}
          </section>

          <section className="locator-section" aria-labelledby="locator-area-title">
            <h2 id="locator-area-title">Area</h2>
            <div className="locator-pair">
              <label className="territory-field">
                <span className="territory-label">Province</span>
                <select className="territory-input" value={provinceCode} onChange={(event) => { setProvinceCode(event.target.value); setTerritoryId(''); setPreview(null); }} required>
                  {provinces.map((province) => (
                    <option key={province.code} value={province.code}>{province.name}</option>
                  ))}
                </select>
              </label>
              <label className="territory-field">
                <span className="territory-label">District, municipality or routing area</span>
                <select className="territory-input" value={territoryId} onChange={(event) => { setTerritoryId(event.target.value); setPreview(null); }}>
                  <option value="">Not sure (an operator will classify it)</option>
                  {officialRoutingTerritories.length ? (
                    <optgroup label="Official administrative routes">
                      {officialRoutingTerritories.map((territory) => (
                        <option key={territory.id} value={territory.id}>{territory.name}</option>
                      ))}
                    </optgroup>
                  ) : null}
                  {localReferenceTerritories.length ? (
                    <optgroup label="Referenced local areas">
                      {localReferenceTerritories.map((territory) => (
                        <option key={territory.id} value={territory.id}>{territory.name}</option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
              </label>
            </div>
            <p className="locator-route">
              <span className={`status-chip ${territoryStatusClass(selectedTerritory)}`}>{routingStatusLabel(selectedTerritory, locale)}</span>
              <span>{selectedTerritory ? `${selectedTerritory.name} · ${territoryTypeLabel(selectedTerritory.type, locale)}` : `${selectedProvince?.name ?? provinceCode}. The operator confirms the area before publication.`}</span>
            </p>
            <details className="quiet-disclosure routing-evidence-disclosure">
              <summary>Source and official routing scope</summary>
              <dl className="locator-facts">
                <div><dt>Source</dt><dd>{sourceLabel(selectedTerritory, locale)}</dd></div>
                <div><dt>Confidence</dt><dd>{confidenceLabel(selectedTerritory, locale)}</dd></div>
                <div><dt>Geometry</dt><dd>{geometryLabel(selectedTerritory, locale)}</dd></div>
                <div><dt>Publication</dt><dd>{publicStatusLabel(selectedTerritory, locale)}</dd></div>
              </dl>
            </details>
          </section>

          <section className="locator-section" aria-labelledby="locator-place-title">
            <h2 id="locator-place-title">About the place</h2>
            <div className="locator-pair">
              <label className="territory-field">
                <span className="territory-label">{t('placeLabel')}</span>
                <input className="territory-input" value={addressLabel} onChange={(event) => setAddressLabel(event.target.value)} required placeholder="Example: house near a public landmark" />
              </label>
              <label className="territory-field">
                <span className="territory-label">{t('landmarkLabel')}</span>
                <input className="territory-input" value={landmark} onChange={(event) => setLandmark(event.target.value)} placeholder="Road, gate colour or landmark" />
              </label>
              <label className="territory-field">
                <span className="territory-label">{t('contactLabel')}</span>
                <input className="territory-input" value={citizenContact} onChange={(event) => setCitizenContact(event.target.value)} placeholder="Phone or email, optional" />
              </label>
            </div>
            <details className="quiet-disclosure">
              <summary>Identity details, optional</summary>
              <div className="locator-pair">
                <label className="territory-field">
                  <span className="territory-label">Name</span>
                  <input className="territory-input" value={citizenName} onChange={(event) => setCitizenName(event.target.value)} />
                </label>
                <label className="territory-field">
                  <span className="territory-label">{t('dipLast4Label')}</span>
                  <input className="territory-input" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={dipLast4} onChange={(event) => setDipLast4(event.target.value.replace(/\D/g, '').slice(0, 4))} aria-describedby="locator-dip-help" />
                  <span className="field-help" id="locator-dip-help">{t('dipLast4Help')}</span>
                </label>
              </div>
            </details>
          </section>

          <section className="locator-section locator-privacy" aria-labelledby="citizen-privacy-notice-heading">
            <h2 id="citizen-privacy-notice-heading">Before you send</h2>
            <p className="locator-section-copy">The platform keeps the point, its accuracy and any name, contact or D.I.P. last 4 digits you give. They are used only for authorized review, follow-up and correction of the record in this staging environment.</p>
            <label className="privacy-consent-check">
              <input type="checkbox" checked={privacyAcknowledged} onChange={(event) => setPrivacyAcknowledged(event.target.checked)} required />
              <span>I understand this submission does not create an official production record and my data will be reviewed by authorized operators.</span>
            </label>
            {notice ? <p className="form-notice success" role="status">{notice}</p> : null}
            {error ? <p className="form-notice error" role="alert">{error}</p> : null}
            <div className="locator-actions">
              <button className="primary-action" type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Submitting…' : t('submitLocation')}
              </button>
              <button className="secondary-action" type="button" onClick={() => void handlePreview()} disabled={isPreviewing}>
                {isPreviewing ? 'Checking point…' : t('checkAddressCode')}
              </button>
            </div>
          </section>
        </form>

      {(preview || roadSuggestion || result) ? (
        <article className="public-task-panel address-preview-panel">
        <div className="panel-head">
          <h3>{t('addressCodePreview')}</h3>
        </div>
        {preview ? (
          <div className="address-code-summary">
            <p>{locale === 'es' ? 'Código provisional de dirección' : 'Provisional address code'}</p>
            <strong>{preview.grid_code}</strong>
            <span>{selectedTerritory?.name ?? preview.territory_name ?? (locale === 'es' ? 'Área pendiente de clasificación' : 'Area pending classification')}</span>
          </div>
        ) : (
          <p className="panel-state">{t('previewPrompt')}</p>
        )}
        {roadSuggestion ? (
          <div className="operator-finding-card">
            <strong>{locale === 'es' ? 'Sugerencias cartográficas' : 'Map suggestions'}</strong>
            {roadSuggestion.suggested_local_area || roadSuggestion.suggested_place_name ? (
              <p>{locale === 'es' ? 'Área local' : 'Local area'}: {roadSuggestion.suggested_local_area || roadSuggestion.suggested_place_name}</p>
            ) : (
              <p>{locale === 'es' ? 'El origen cartográfico no devolvió un área local.' : 'The map source did not return a local area.'}</p>
            )}
            {roadSuggestion.suggested_road_name ? (
              <p>{locale === 'es' ? 'Vía' : 'Road'}: {roadSuggestion.suggested_road_name}</p>
            ) : (
              <p>{locale === 'es' ? 'No se encontró nombre de vía cerca del punto.' : 'No road name was found near this point.'}</p>
            )}
            <span className="status-chip warn">{locale === 'es' ? 'Sugerencia cartográfica · requiere revisión' : 'Map suggestion · review required'}</span>
            <p className="institutional-note">{locale === 'es' ? 'Fuente' : 'Source'}: {roadSuggestion.source_attribution}. {locale === 'es' ? 'Estos nombres no son oficiales hasta que sean revisados.' : 'These names are not official until reviewed.'}</p>
          </div>
        ) : null}
        {preview?.duplicate_hints?.length ? (
          <details className="quiet-disclosure">
            <summary>{locale === 'es' ? 'Posible coincidencia cercana' : 'Possible nearby match'}</summary>
            <ul className="mini-list">
              {preview.duplicate_hints.map((hint) => (
                <li key={`${hint.source}-${hint.id}`}>
                  <strong>{hint.label}</strong>
                  <span>{hint.distance_meters}m {locale === 'es' ? 'de distancia' : 'away'} · {hint.code ?? (locale === 'es' ? 'código pendiente' : 'code pending')}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <p className="institutional-note">{locale === 'es' ? 'No se encontró coincidencia cercana para este punto.' : 'No nearby match was found for this point.'}</p>
        )}
        {result ? (
          <div className="submission-receipt-card" ref={receiptRef} role="status" aria-live="polite" tabIndex={-1}>
            <div>
              <p className="section-label">{locale === 'es' ? 'Recibo de registro' : 'Submission receipt'}</p>
              <h4>{locale === 'es' ? 'Ubicación enviada para revisión oficial' : 'Location submitted for official review'}</h4>
              <p>{locale === 'es' ? 'El registro no se publica automáticamente. Un operador revisará el punto, duplicados, área de enrutamiento y sugerencias de vía.' : 'This record is not published automatically. An operator will review the point, duplicates, routing area, and road suggestions.'}</p>
            </div>
            <dl className="receipt-code-list">
              <div><dt>{locale === 'es' ? 'Código provisional' : 'Provisional address code'}</dt><dd>{result.grid_code}</dd></div>
              <div><dt>{locale === 'es' ? 'Código de seguimiento' : 'Tracking code'}</dt><dd>{receiptTrackingCode ?? (locale === 'es' ? 'Pendiente' : 'Pending')}</dd></div>
              <div><dt>{locale === 'es' ? 'Estado' : 'Status'}</dt><dd>{result.automation?.process_stage ?? localizedStatusLabel(result.status)}</dd></div>
            </dl>
            <p className="institutional-note"><strong>{locale === 'es' ? 'Siguiente paso:' : 'Next step:'}</strong> {result.automation?.next_best_action_label ?? (locale === 'es' ? 'Un operador revisará el punto antes de cualquier publicación.' : 'An operator will review the point before any publication.')}</p>
            {result.automation?.routing?.assigned ? (
              <p className="institutional-note"><strong>{locale === 'es' ? 'Área asignada:' : 'Assigned route:'}</strong> {result.automation.routing.territory_name}</p>
            ) : null}
            <div className="receipt-actions">
              {receiptTrackingCode ? (
                <a className="primary-action inline-action-link" href={`/track?code=${encodeURIComponent(receiptTrackingCode)}`}>{locale === 'es' ? 'Seguir esta solicitud' : 'Track this request'}</a>
              ) : null}
              <button className="secondary-action" type="button" onClick={() => { setResult(null); setPreview(null); setNotice(null); }}>{locale === 'es' ? 'Registrar otra ubicación' : 'Register another location'}</button>
            </div>
          </div>
        ) : null}
        <p className="submission-security-note">{locale === 'es' ? 'Todos los envíos se protegen y son revisados por operadores autorizados.' : 'All submissions are protected and reviewed by authorized operators.'}</p>
        </article>
      ) : null}
      </div>
    </section>
  );
}
