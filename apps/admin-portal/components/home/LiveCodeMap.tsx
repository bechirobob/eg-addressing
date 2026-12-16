'use client';

import type { Circle, CircleMarker, LatLng as LeafletLatLng, Map as LeafletMap } from 'leaflet';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { EXAMPLE_LOCATION_CODE, REGION_NAMES, areaOutline, decodeLocationCode, encodeLocationCode, regionOutline, type DecodedLocationCode } from '../../lib/location-code';
import { keepCodes } from '../keep-codes';
import { CLOSE_UP_ZOOM, CodeDrawing, MAP_COLOURS, boundsOf, createBaseMap, type LeafletModule } from '../map-kit';
import { HomeActionButton, HomeActionLink } from './HomeAction';

const EXAMPLE = EXAMPLE_LOCATION_CODE;
const SPOT_AREA_M2 = 25;

type Stage = 'idle' | 'region' | 'area' | 'spot' | 'status';
type Source = 'tour' | 'typed' | 'tap' | 'gps';
type Registry = { state: 'idle' | 'loading' | 'published' | 'none' | 'error'; label?: string; place?: string };
type MapParts = { L: LeafletModule; map: LeafletMap; drawing: CodeDrawing; dot?: CircleMarker; ring?: Circle };

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function prefersStill() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Runs a map move and resolves when it ends, or after a few seconds if it never reports. */
function settle(map: LeafletMap, move: () => void) {
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 4000);
    map.once('moveend', () => {
      window.clearTimeout(timer);
      resolve();
    });
    move();
  });
}

function gpsNote(accuracy: number) {
  const metres = Math.max(1, Math.round(accuracy));
  if (metres <= 5) return `Your phone places you to within about ${metres} m: this square or the one beside it.`;
  const squares = Math.max(2, Math.round((Math.PI * accuracy * accuracy) / SPOT_AREA_M2));
  return `Your phone places you to within about ${metres} m, so the reading could fall in any of about ${squares.toLocaleString('en')} squares. Stay still at the entrance for a moment; the reading usually narrows.`;
}

/**
 * The homepage hero: a live map of the national grid. On arrival it types the example code and
 * reads it out part by part on the map; after that the visitor types a code, taps the map or
 * follows their own position, and every square they land on shows its code and what the register
 * holds for it.
 */
export function LiveCodeMap({ apiBaseUrl }: { apiBaseUrl: string }) {
  const mapElement = useRef<HTMLDivElement>(null);
  const parts = useRef<MapParts | null>(null);
  // Each new action takes a ticket; a sequence still running stops when its ticket is no longer current.
  const ticket = useRef(0);
  const watchId = useRef<number | null>(null);
  const lookedUp = useRef('');
  const handlers = useRef({ tap: (_at: LeafletLatLng) => {}, interrupt: () => {} });

  const [ready, setReady] = useState(false);
  const [value, setValue] = useState('');
  const [pressed, setPressed] = useState(false);
  const [selection, setSelection] = useState<DecodedLocationCode | null>(null);
  const [source, setSource] = useState<Source>('tour');
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState('');
  const [registry, setRegistry] = useState<Registry>({ state: 'idle' });
  const [following, setFollowing] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');

  async function lookup(code: string) {
    if (lookedUp.current === code) return;
    lookedUp.current = code;
    setRegistry({ state: 'loading' });
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/public/issuance/${encodeURIComponent(code)}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { match_status?: string; publication_state?: string; address_label?: string; jurisdiction?: string };
      if (lookedUp.current !== code) return;
      const published = body.match_status === 'verified' && body.publication_state === 'published';
      setRegistry(published ? { state: 'published', label: body.address_label, place: body.jurisdiction } : { state: 'none' });
    } catch {
      if (lookedUp.current === code) setRegistry({ state: 'error' });
    }
  }

  async function show(decoded: DecodedLocationCode, origin: Source) {
    const current = parts.current;
    if (!current) return;
    const mine = ++ticket.current;
    const live = () => ticket.current === mine;
    const { map, drawing } = current;
    setSelection(decoded);
    setSource(origin);
    setError('');
    setValue(decoded.code);
    void lookup(decoded.code);

    const centre: [number, number] = [decoded.latitude, decoded.longitude];
    if (origin === 'tap' || origin === 'gps' || prefersStill()) {
      drawing.clear();
      drawing.area(decoded);
      drawing.spot(decoded);
      setStage('status');
      if (origin === 'tap' && map.getZoom() < 18) {
        drawing.grid(decoded, 10);
        void settle(map, () => drawing.fly(() => map.flyTo(centre, CLOSE_UP_ZOOM, { duration: 0.9 }), { centre, zoom: CLOSE_UP_ZOOM })).then(() => {
          if (!live()) return;
          drawing.grid(decoded, 1);
          drawing.arrangeNotes();
        });
        return;
      }
      if (origin === 'typed' || origin === 'tour') map.setView(centre, CLOSE_UP_ZOOM, { animate: false });
      drawing.grid(decoded, 1);
      drawing.arrangeNotes();
      return;
    }

    const tour = origin === 'tour';
    setStage('region');
    drawing.clear();
    drawing.region(decoded.region);
    const regionCorners = regionOutline(decoded.region);
    await settle(map, () => drawing.fly(() => map.flyToBounds(boundsOf(regionCorners), { padding: [24, 24], duration: tour ? 1.4 : 0.9 }), drawing.framing(regionCorners, [24, 24], [24, 24])));
    if (!live()) return;
    drawing.arrangeNotes();
    await sleep(tour ? 1500 : 500);
    if (!live()) return;

    setStage('area');
    drawing.clear();
    drawing.region(decoded.region, false);
    drawing.area(decoded);
    drawing.grid(decoded, 10);
    const areaCorners = areaOutline(decoded);
    await settle(map, () => drawing.fly(() => map.flyToBounds(boundsOf(areaCorners), { padding: [36, 36], duration: tour ? 1.8 : 1.2 }), drawing.framing(areaCorners, [36, 36], [36, 36])));
    if (!live()) return;
    drawing.arrangeNotes();
    await sleep(tour ? 1700 : 500);
    if (!live()) return;

    setStage('spot');
    drawing.clear();
    drawing.area(decoded, false);
    drawing.grid(decoded, 10);
    drawing.spot(decoded);
    await settle(map, () => drawing.fly(() => map.flyTo(centre, CLOSE_UP_ZOOM, { duration: tour ? 1.8 : 1.2 }), { centre, zoom: CLOSE_UP_ZOOM }));
    if (!live()) return;
    // The 5 m grid waits for the landing: drawn earlier, the zoom animation stretches its lines.
    drawing.grid(decoded, 1);
    drawing.arrangeNotes();
    await sleep(tour ? 1200 : 200);
    if (live()) setStage('status');
  }

  function stopFollowing() {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setFollowing(false);
  }

  function startFollowing() {
    if (!('geolocation' in navigator)) {
      setGpsMessage('This browser cannot share a location. Tap the map instead.');
      return;
    }
    ticket.current++;
    setFollowing(true);
    setGpsMessage('Waiting for your location. Your browser may ask first.');
    let first = true;
    watchId.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const current = parts.current;
        if (!current) return;
        const { L, map } = current;
        const at: [number, number] = [coords.latitude, coords.longitude];
        if (!current.ring) current.ring = L.circle(at, { radius: coords.accuracy, color: MAP_COLOURS.spot, weight: 1, fillColor: MAP_COLOURS.spot, fillOpacity: 0.1, interactive: false }).addTo(map);
        else current.ring.setLatLng(at).setRadius(coords.accuracy);
        if (!current.dot) current.dot = L.circleMarker(at, { radius: 7, color: '#ffffff', weight: 3, fillColor: MAP_COLOURS.spot, fillOpacity: 1, interactive: false }).addTo(map);
        else current.dot.setLatLng(at);

        const code = encodeLocationCode(coords.latitude, coords.longitude);
        if (!code) {
          setGpsMessage('You are outside Equatorial Guinea, where the national grid has no squares. Tap the map to try a spot in Malabo.');
          return;
        }
        if (first) map.setView(at, 19, { animate: !prefersStill() });
        else if (!map.getBounds().pad(-0.2).contains(at)) map.panTo(at);
        first = false;
        setGpsMessage(gpsNote(coords.accuracy));
        const decoded = decodeLocationCode(code);
        if (decoded) void show(decoded, 'gps');
      },
      (failure) => {
        if (failure.code === failure.PERMISSION_DENIED) {
          stopFollowing();
          setGpsMessage('Location is blocked for this site. Allow it in your browser, or tap the map instead.');
          return;
        }
        // A lost signal or a slow fix does not end the watch: the next reading replaces this, and
        // after a first fix the last reading simply stays on the map.
        if (first) setGpsMessage('Your location has not come through yet. Try in the open, or tap the map instead.');
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  }

  handlers.current = {
    tap: (at) => {
      const code = encodeLocationCode(at.lat, at.lng);
      if (following) stopFollowing();
      if (!code) {
        ticket.current++;
        setError('That point is outside the national grid. Tap a spot on land in Equatorial Guinea.');
        return;
      }
      const decoded = decodeLocationCode(code);
      if (decoded) void show(decoded, 'tap');
    },
    interrupt: () => {
      ticket.current++;
    },
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import('leaflet');
      if (cancelled || !mapElement.current || parts.current) return;
      const map = createBaseMap(L, mapElement.current, { interactive: true });
      parts.current = { L, map, drawing: new CodeDrawing(L, map) };
      map.on('click', (event) => handlers.current.tap(event.latlng));
      map.on('dragstart', () => handlers.current.interrupt());
      setReady(true);
    })();
    return () => {
      cancelled = true;
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      parts.current?.map.remove();
      parts.current = null;
    };
  }, []);

  // The opening: the example code is typed into the field and read out on the map, once.
  useEffect(() => {
    if (!ready) return;
    const decoded = decodeLocationCode(EXAMPLE);
    if (!decoded) return;
    if (prefersStill()) {
      void show(decoded, 'tour');
      return;
    }
    const mine = ticket.current;
    let stopped = false;
    (async () => {
      await sleep(600);
      for (let i = 1; i <= EXAMPLE.length; i++) {
        if (stopped || ticket.current !== mine) return;
        setValue(EXAMPLE.slice(0, i));
        await sleep(80);
      }
      if (stopped || ticket.current !== mine) return;
      setPressed(true);
      await sleep(240);
      setPressed(false);
      if (!stopped && ticket.current === mine) void show(decoded, 'tour');
    })();
    return () => {
      stopped = true;
    };
    // The opening runs once, when the map is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const decoded = decodeLocationCode(value);
    if (!decoded) {
      ticket.current++;
      setError('That is not an address code. A code has two letters, four letters and four digits, like BI-CNZA-6847.');
      return;
    }
    if (following) stopFollowing();
    void show(decoded, 'typed');
  }

  const order: Stage[] = ['region', 'area', 'spot'];
  const step = (name: Stage) => {
    if (stage === 'status') return 'is-done';
    if (stage === name) return 'is-current';
    if (stage === 'idle') return 'is-waiting';
    return order.indexOf(name) < order.indexOf(stage) ? 'is-done' : 'is-waiting';
  };

  return (
    <section className="live-hero" aria-labelledby="live-hero-title">
      <div className="live-hero-intro">
        <h1 id="live-hero-title">Every place in Equatorial Guinea has a code</h1>
        <p className="live-hero-lead">Type a code, tap the map, or let your phone find where you are. Each code names one 5&nbsp;m square, and you can register yours as your address.</p>
        <form className="live-check" onSubmit={submit} role="search" aria-label="Check an address code">
          <label htmlFor="live-code">Address code</label>
          <div className="live-check-row">
            <input
              id="live-code"
              value={value}
              onChange={(event) => {
                ticket.current++;
                setError('');
                setValue(event.target.value.toUpperCase());
              }}
              onFocus={() => {
                // Taking the field stops the opening where it is.
                ticket.current++;
              }}
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'live-code-error' : undefined}
            />
            <HomeActionButton type="submit" tone="primary" className={pressed ? 'is-pressed' : undefined}>
              Check
            </HomeActionButton>
          </div>
          {error ? (
            <p id="live-code-error" className="live-check-error" role="alert">
              {keepCodes(error)}
            </p>
          ) : null}
        </form>
        <div className="live-actions">
          <HomeActionButton tone="secondary" className="live-locate" pressed={following} onClick={() => (following ? stopFollowing() : startFollowing())}>
            {following ? 'Stop following me' : 'Use my location'}
          </HomeActionButton>
          <HomeActionLink href="#how-it-works" tone="secondary" down>
            How it works
          </HomeActionLink>
        </div>
        {gpsMessage ? <p className="live-gps-note">{gpsMessage}</p> : null}
      </div>

      <div className="live-map" ref={mapElement} role="region" aria-label="Map of Equatorial Guinea's address grid. Tap a spot to see its code." />

      <div className="live-readout" aria-live="polite">
        {selection ? (
          <>
            <p className="live-readout-code">
              <span className="code-part-region">{selection.region}</span>
              <span className="code-part-dash">-</span>
              <span className="code-part-area">{selection.area}</span>
              <span className="code-part-dash">-</span>
              <span className="code-part-spot">{selection.spot}</span>
            </p>
            <p className="live-readout-source">
              {source === 'tour' ? "Here's an example, read one part at a time." : source === 'typed' ? "Here's the code you typed, on the map." : source === 'tap' ? 'This is the code of the square you tapped.' : "This is the code of the square you're standing in."}
            </p>
            <ol className="live-notes">
              <li className={step('region')}>
                <span className="live-note-key code-part-region">{selection.region}</span>
                <span>
                  You&apos;re on the {REGION_NAMES[selection.region]} grid, one of three: BI Bioko, RM Río Muni and AN Annobón.
                </span>
              </li>
              <li className={step('area')}>
                <span className="live-note-key code-part-area">{selection.area}</span>
                <span>These four letters name one 500&nbsp;m area of that grid.</span>
              </li>
              <li className={step('spot')}>
                <span className="live-note-key code-part-spot">{selection.spot}</span>
                <span>
                  Row {selection.spot.slice(0, 2)} counting from the south, column {selection.spot.slice(2)} from the west. Where they cross is one 5&nbsp;m square.
                </span>
              </li>
              <li className={stage === 'status' ? 'is-current' : 'is-waiting'}>
                <span className="live-note-key">Register</span>
                <span>
                  {registry.state === 'loading' || registry.state === 'idle' ? 'Looking it up in the register.' : null}
                  {registry.state === 'published' ? (
                    <>
                      This is a published address: {registry.label}
                      {registry.place ? `, ${registry.place}` : ''}. <a href={`/issue?code=${encodeURIComponent(selection.code)}`}>Open the record</a>
                    </>
                  ) : null}
                  {registry.state === 'none' ? (
                    <>
                      Nobody has registered an address here yet. If this is your entrance, register it and an officer will review it. <a href="/geotag">Register a location</a>
                    </>
                  ) : null}
                  {registry.state === 'error' ? "We couldn't reach the register just now. The code comes from the map, so it's still right." : null}
                </span>
              </li>
            </ol>
          </>
        ) : (
          <p className="live-readout-source">Loading the map.</p>
        )}
      </div>
    </section>
  );
}
