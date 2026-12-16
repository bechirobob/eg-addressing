'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useRef, useState } from 'react';
import type { Map as LeafletMap, LeafletMouseEvent } from 'leaflet';

import { useTranslation } from './i18n';
import { keepCodes } from './keep-codes';
import { CLOSE_UP_ZOOM, CodeDrawing, boundsOf, createBaseMap } from './map-kit';
import { resolveBrowserApiBaseUrl } from './sessionClient';
import {
  EXAMPLE_LOCATION_CODE,
  REGION_NAMES,
  areaOutline,
  decodeLocationCode,
  encodeLocationCode,
  regionOutline,
  type DecodedLocationCode,
  type Region,
} from '../lib/location-code';
import { useReducedMotion } from '../lib/use-reduced-motion';

export type PublicExtract = {
  query: string;
  /** verified or not-found from the register; unavailable or busy when it gave no answer. */
  match_status: string;
  public_code: string | null;
  address_label: string;
  jurisdiction: string;
  verification_status: string;
  publication_state: string;
  verification_note: string;
  issuance_method?: string;
  source?: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracy_meters?: number | null;
  address_id?: string | null;
  document_title?: string;
  document_reference?: string;
  record_locator?: string | null;
  issued_for?: string;
  issuing_authority?: string;
  extract_status?: string;
};

type PublicIssuancePanelProps = {
  initialExtract: PublicExtract;
  apiBaseUrl: string;
};

const REGIONS: Region[] = ['BI', 'RM', 'AN'];

// Room for the toggle in the map's bottom-left corner and the zoom buttons in the bottom-right one.
const fitPadding: { paddingTopLeft: [number, number]; paddingBottomRight: [number, number] } = {
  paddingTopLeft: [28, 28],
  paddingBottomRight: [28, 84],
};

const CORRECTION_TYPES = [
  { value: 'record-update', label: 'The address details are wrong' },
  { value: 'location-fix', label: 'The square is in the wrong place' },
] as const;

function unansweredExtract(query: string, reason: 'unavailable' | 'busy'): PublicExtract {
  return {
    query,
    match_status: reason,
    public_code: null,
    address_label: 'Registry extract unavailable',
    jurisdiction: 'National addressing public service',
    verification_status: 'not-found',
    publication_state: 'unpublished',
    verification_note: 'Public extract service is temporarily unavailable.',
    extract_status: 'not-available',
  };
}

function squareAt(latitude?: number | null, longitude?: number | null): DecodedLocationCode | null {
  if (latitude == null || longitude == null) return null;
  const code = encodeLocationCode(latitude, longitude);
  return code ? decodeLocationCode(code) : null;
}

function CodeParts({ square }: { square: DecodedLocationCode }) {
  return (
    <>
      <span className="code-part-region">{square.region}</span>
      <span className="code-part-dash">-</span>
      <span className="code-part-area">{square.area}</span>
      <span className="code-part-dash">-</span>
      <span className="code-part-spot">{square.spot}</span>
    </>
  );
}

export function PublicIssuancePanel({ initialExtract, apiBaseUrl }: PublicIssuancePanelProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const browserApiBaseUrl = resolveBrowserApiBaseUrl(apiBaseUrl);
  const [query, setQuery] = useState(initialExtract.public_code ?? initialExtract.query);
  const [checked, setChecked] = useState(initialExtract.query);
  const [extract, setExtract] = useState(initialExtract);
  const [closeUp, setCloseUp] = useState(false);
  const [isLookupLoading, setIsLookupLoading] = useState(false);
  const [correctionType, setCorrectionType] = useState<string>(CORRECTION_TYPES[0].value);
  const [note, setNote] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCorrectionSubmitting, setIsCorrectionSubmitting] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const drawingRef = useRef<CodeDrawing | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const lookupRef = useRef<(value: string) => Promise<void>>(async () => undefined);
  const requestRef = useRef(0);

  const published = extract.match_status === 'verified';
  const busy = extract.match_status === 'busy';
  const unavailable = busy || extract.match_status === 'unavailable';
  const typedSquare = decodeLocationCode(checked);
  const recordSquare = published ? squareAt(extract.latitude, extract.longitude) : null;
  const square = typedSquare ?? recordSquare;
  const canPrint = published && extract.extract_status === 'ready';

  async function lookup(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;
    // A typed code is read the same with or without dashes and in any case; ask in its written form.
    const asked = decodeLocationCode(trimmed)?.code ?? trimmed;
    const request = ++requestRef.current;
    setQuery(asked);
    setChecked(asked);
    setCloseUp(false);
    setIsLookupLoading(true);
    window.history.replaceState(null, '', `?code=${encodeURIComponent(asked)}`);
    let next: PublicExtract;
    try {
      const response = await fetch(`${browserApiBaseUrl}/api/v1/public/issuance/${encodeURIComponent(asked)}`);
      if (response.status === 429) next = unansweredExtract(asked, 'busy');
      else if (!response.ok) throw new Error('issuance lookup failed');
      else next = (await response.json()) as PublicExtract;
    } catch {
      next = unansweredExtract(asked, 'unavailable');
    }
    // A later tap or search wins over a slower earlier answer.
    if (request !== requestRef.current) return;
    setExtract(next);
    setIsLookupLoading(false);
  }
  lookupRef.current = lookup;

  function handleLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void lookup(query);
  }

  async function handleCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    if (!privacyAcknowledged) {
      setError('Tick the privacy notice before you send the report.');
      return;
    }
    setIsCorrectionSubmitting(true);
    try {
      const response = await fetch(`${browserApiBaseUrl}/api/v1/public/corrections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: extract.public_code ?? checked,
          public_code: extract.public_code,
          address_id: extract.address_id,
          correction_type: correctionType,
          reason: CORRECTION_TYPES.find((type) => type.value === correctionType)?.label ?? correctionType,
          note,
          reporter_name: reporterName.trim() || null,
          reporter_contact: reporterContact.trim() || null,
          privacy_notice_acknowledged: privacyAcknowledged,
        }),
      });
      const payload = (await response.json()) as { detail?: unknown };
      if (!response.ok) {
        setError(typeof payload.detail === 'string' ? payload.detail : t('unableSubmitCorrection'));
        return;
      }
      setNotice(t('correctionSubmitted'));
      setNote('');
      setReporterName('');
      setReporterContact('');
    } catch {
      setError(t('unableSubmitCorrection'));
    } finally {
      setIsCorrectionSubmitting(false);
    }
  }

  // The map draws whatever the check found: the square a code names, or the square a published
  // record's entrance sits in. Tapping the map checks the square under the finger.
  useEffect(() => {
    let cancelled = false;
    async function setupMap() {
      if (!mapContainerRef.current || mapRef.current) return;
      const L = await import('leaflet');
      if (cancelled || !mapContainerRef.current) return;
      const map = createBaseMap(L, mapContainerRef.current, { interactive: true });
      const drawing = new CodeDrawing(L, map);
      drawingRef.current = drawing;
      // Notes are placed again after every zoom so they stay inside the map and off each other.
      map.on('zoomend', () => drawing.arrangeNotes(toggleRef.current ? [toggleRef.current] : []));
      map.on('click', (event: LeafletMouseEvent) => {
        const code = encodeLocationCode(event.latlng.lat, event.latlng.lng);
        if (code) void lookupRef.current(code);
      });
      mapRef.current = map;
      setMapReady(true);
    }
    void setupMap();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      drawingRef.current = null;
    };
  }, []);

  const squareCode = square?.code ?? null;
  useEffect(() => {
    const map = mapRef.current;
    const drawing = drawingRef.current;
    if (!mapReady || !map || !drawing) return;
    const shown = squareCode ? decodeLocationCode(squareCode) : null;
    const animate = !reduceMotion;
    map.stop();
    drawing.clear();

    // Once the view settles: the 5 m grid in the close-up, then the notes. The grid waits because
    // Leaflet scales vector layers while it zooms, and a dense grid drawn mid-flight reads as plaid.
    const settled = () => {
      if (shown && closeUp) drawing.grid(shown, 1);
      drawing.arrangeNotes(toggleRef.current ? [toggleRef.current] : []);
    };
    map.once('moveend', settled);

    if (!shown) {
      for (const region of REGIONS) drawing.region(region);
      map.fitBounds(boundsOf(REGIONS.flatMap((region) => regionOutline(region))), { ...fitPadding, animate });
    } else if (closeUp) {
      drawing.area(shown, false);
      drawing.spot(shown);
      const centre: [number, number] = [shown.latitude, shown.longitude];
      if (animate) drawing.fly(() => map.flyTo(centre, CLOSE_UP_ZOOM, { duration: 1.2 }), { centre, zoom: CLOSE_UP_ZOOM });
      else map.setView(centre, CLOSE_UP_ZOOM, { animate: false });
    } else {
      drawing.area(shown);
      drawing.grid(shown, 10);
      drawing.band(shown, 'row');
      drawing.band(shown, 'column');
      drawing.spot(shown);
      const corners = areaOutline(shown);
      const bounds = boundsOf(corners);
      if (animate) drawing.fly(() => map.flyToBounds(bounds, { ...fitPadding, duration: 1.4 }), drawing.framing(corners, fitPadding.paddingTopLeft, fitPadding.paddingBottomRight));
      else map.fitBounds(bounds, { ...fitPadding, animate: false });
    }
    return () => {
      map.off('moveend', settled);
    };
  }, [mapReady, squareCode, closeUp, reduceMotion]);

  let heading: string;
  let summary: string;
  if (published) {
    heading = extract.address_label;
    summary = extract.verification_note;
  } else if (busy) {
    heading = 'Too many checks at once';
    summary = 'The register is limiting checks from this connection. Wait a minute, then try again.';
  } else if (unavailable) {
    heading = 'The register did not answer';
    summary = square
      ? `The map still shows ${square.code}, because the square comes from the code itself. Try the register again in a moment.`
      : 'Try again in a moment.';
  } else if (typedSquare) {
    heading = 'No published address yet';
    summary = `${typedSquare.code} is a 5 m square in ${REGION_NAMES[typedSquare.region]}. No address has been published for it yet. If your entrance is in this square, register the location and an operator reviews it.`;
  } else {
    heading = 'No published address matches';
    summary = `Nothing published matches “${checked}”. Address codes have three parts, like ${EXAMPLE_LOCATION_CODE}: the region, the 500 m area and the 5 m square.`;
  }

  return (
    <section className="locator-flow">
      <div className="locator-map-column">
        <div className="locator-map-frame">
          <div className="locator-map-stage">
            <div className="locator-map" ref={mapContainerRef} role="region" aria-label="Map of the checked square. Tap the map to check the square under it." />
            <button ref={toggleRef} className="secondary-action locator-map-toggle" type="button" disabled={!square} aria-pressed={closeUp} onClick={() => setCloseUp((value) => !value)}>
              {closeUp ? 'Show the 500 m area' : 'Show the 5 m square'}
            </button>
          </div>
          <dl className="locator-readout" aria-live="polite">
            <div className="locator-readout-code">
              <dt>Square code</dt>
              <dd>{square ? <CodeParts square={square} /> : 'No square yet'}</dd>
            </div>
            <div>
              <dt>Latitude</dt>
              <dd>{square ? square.latitude.toFixed(6) : '—'}</dd>
            </div>
            <div>
              <dt>Longitude</dt>
              <dd>{square ? square.longitude.toFixed(6) : '—'}</dd>
            </div>
            <div>
              <dt>Register</dt>
              <dd className={published ? 'locator-status-published' : undefined}>
                {isLookupLoading ? 'Checking…' : published ? 'Published' : unavailable ? 'No answer' : 'Not published'}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="locator-main">
        <section className="locator-section" aria-labelledby="check-search-title">
          <h2 id="check-search-title">{t('searchPublicRegistry')}</h2>
          <form className="locator-search" onSubmit={handleLookup}>
            <label className="territory-field">
              <span className="territory-label">Code or address</span>
              <input
                className="territory-input locator-code-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                required
              />
            </label>
            <button className="primary-action" type="submit" disabled={isLookupLoading}>
              {isLookupLoading ? t('checking') : t('checkAddressCode')}
            </button>
          </form>
          <p className="locator-locate-hint">
            Example:{' '}
            <button className="inline-link-button" type="button" onClick={() => void lookup(EXAMPLE_LOCATION_CODE)}>
              {EXAMPLE_LOCATION_CODE}
            </button>
            . You can also tap any square on the map.
          </p>
        </section>

        <section className="locator-section locator-result" aria-labelledby="check-result-title" aria-busy={isLookupLoading}>
          <h2 id="check-result-title">{heading}</h2>
          <p className="locator-section-copy">{keepCodes(summary)}</p>
          {published ? (
            <dl className="locator-facts">
              <div>
                <dt>{t('publicCode')}</dt>
                <dd>{extract.public_code ?? t('notAssigned')}</dd>
              </div>
              <div>
                <dt>Area</dt>
                <dd>{extract.jurisdiction}</dd>
              </div>
              <div>
                <dt>{t('accuracy')}</dt>
                <dd>{extract.accuracy_meters != null ? `± ${extract.accuracy_meters} m` : t('notRecorded')}</dd>
              </div>
            </dl>
          ) : null}
          {!published && typedSquare && !unavailable ? (
            <div className="locator-actions">
              <Link className="primary-action" href="/geotag">
                {t('navRegisterLocation')}
              </Link>
            </div>
          ) : null}
          {published ? (
            <details className="quiet-disclosure">
              <summary>Registry extract details</summary>
              <dl className="locator-facts">
                <div>
                  <dt>{t('documentReference')}</dt>
                  <dd>{extract.document_reference ?? t('pendingLookup')}</dd>
                </div>
                <div>
                  <dt>{t('verificationLevel')}</dt>
                  <dd>{extract.verification_status}</dd>
                </div>
                <div>
                  <dt>{t('publicationState')}</dt>
                  <dd>{extract.publication_state}</dd>
                </div>
                <div>
                  <dt>{t('issuanceMethod')}</dt>
                  <dd>{extract.issuance_method ?? t('notRecorded')}</dd>
                </div>
                <div>
                  <dt>{t('registrySource')}</dt>
                  <dd>{extract.source ?? t('notRecorded')}</dd>
                </div>
                <div>
                  <dt>{t('coordinates')}</dt>
                  <dd>
                    {extract.latitude != null && extract.longitude != null ? `${extract.latitude}, ${extract.longitude}` : t('noPublicCoordinate')}
                  </dd>
                </div>
                <div className="locator-facts-full">
                  <dt>{t('issuingAuthority')}</dt>
                  <dd>{extract.issuing_authority ?? `${t('republic')} · ${t('homeTitle')}`}</dd>
                </div>
              </dl>
              <div className="locator-actions">
                <button className="secondary-action" type="button" onClick={() => window.print()} disabled={!canPrint}>
                  {t('printExtract')}
                </button>
                {canPrint ? null : <span className="locator-locate-hint">{t('printAvailableAfterVerified')}</span>}
              </div>
            </details>
          ) : null}
        </section>

        <section className="locator-section" aria-labelledby="check-correction-title">
          <h2 id="check-correction-title">{t('reportNeedsReview')}</h2>
          <details className="quiet-disclosure">
            <summary>{t('openCorrectionForm')}</summary>
            <form className="locator-form locator-correction" onSubmit={handleCorrection}>
              <label className="territory-field">
                <span className="territory-label">What needs review</span>
                <select className="territory-input" value={correctionType} onChange={(event) => setCorrectionType(event.target.value)}>
                  {CORRECTION_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="territory-field">
                <span className="territory-label">{t('notes')}</span>
                <textarea className="territory-input territory-textarea" value={note} onChange={(event) => setNote(event.target.value)} rows={4} maxLength={500} />
              </label>
              <div className="locator-pair">
                <label className="territory-field">
                  <span className="territory-label">{t('yourName')}</span>
                  <input className="territory-input" value={reporterName} onChange={(event) => setReporterName(event.target.value)} autoComplete="name" />
                </label>
                <label className="territory-field">
                  <span className="territory-label">{t('contact')}</span>
                  <input className="territory-input" value={reporterContact} onChange={(event) => setReporterContact(event.target.value)} placeholder="Phone or email, optional" />
                </label>
              </div>
              <div className="locator-privacy">
                <p className="locator-section-copy">This report keeps your name, contact, notes and the code you checked. They are used only for authorized review and follow-up in this staging environment.</p>
                <label className="privacy-consent-check">
                  <input type="checkbox" checked={privacyAcknowledged} onChange={(event) => setPrivacyAcknowledged(event.target.checked)} required />
                  <span>I understand this report does not change an official record until authorized operators review it.</span>
                </label>
              </div>
              {notice ? <p className="form-notice success" role="status">{notice}</p> : null}
              {error ? <p className="form-notice error" role="alert">{error}</p> : null}
              <div className="locator-actions">
                <button className="primary-action" type="submit" disabled={isCorrectionSubmitting}>
                  {isCorrectionSubmitting ? t('submitting') : t('submitCorrectionReport')}
                </button>
              </div>
            </form>
          </details>
        </section>

        <section className="locator-section" aria-labelledby="check-meaning-title">
          <h2 id="check-meaning-title">{t('publicConfirmationNotTitle')}</h2>
          <ul className="locator-guide">
            <li>{t('extractGuide1')}</li>
            <li>{t('extractGuide2')}</li>
            <li>{t('extractGuide3')}</li>
            <li>{t('extractGuide4')}</li>
          </ul>
        </section>
      </div>
    </section>
  );
}
