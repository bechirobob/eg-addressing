'use client';

import type { LayerGroup, Map as LeafletMap } from 'leaflet';
import { LayoutGroup, motion, useInView } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { REGION_NAMES, areaOutline, decodeLocationCode, regionOutline, spotOutline, type LatLng, type Region } from '../../lib/location-code';
import { useReducedMotion } from '../../lib/use-reduced-motion';
import { CodeDrawing, createBaseMap, type LeafletModule } from '../map-kit';
import { AddressPlate, PLACES, PlateFeed, REGION_COLOURS } from './AddressPlate';
import { Reveal } from './HomeSections';

type Scope = 'EG' | Region;

/** What the map frames: the whole country, the plate's region around its town, or the town's square. */
type View = 'country' | 'region' | 'town';

const SCOPES: { key: Scope; label: string }[] = [
  { key: 'EG', label: 'Equatorial Guinea' },
  { key: 'BI', label: REGION_NAMES.BI },
  { key: 'RM', label: REGION_NAMES.RM },
  { key: 'AN', label: REGION_NAMES.AN },
];

const ALL_REGIONS: Region[] = ['BI', 'RM', 'AN'];

// Long enough to watch the code change under the middle of the map on the way.
const FLIGHT_SECONDS = 1.6;

function scopeColour(scope: Scope) {
  return scope === 'EG' ? 'var(--ink)' : REGION_COLOURS[scope];
}

function townsIn(scope: Scope) {
  return PLACES.flatMap((place, index) => (scope === 'EG' || place.region === scope ? [index] : []));
}

/** The corners and their mirror images through a point, so a framing of them is centred on it. */
function centredOn(point: LatLng, corners: LatLng[]): LatLng[] {
  return corners.flatMap(([latitude, longitude]): LatLng[] => [
    [latitude, longitude],
    [2 * point[0] - latitude, 2 * point[1] - longitude],
  ]);
}

/**
 * How it works, shown before it is explained: a plate with a real code, and a map of where that
 * square is. A region or town button flies the map to the plate's town, and while it flies the
 * plate reads the code of the square under the middle of the map, landing on the town's square.
 * The map moves only when a button is pressed, so it never takes over the page scroll.
 */
export function PlateShowcase() {
  const reduce = useReducedMotion();
  const mapElement = useRef<HTMLDivElement>(null);
  const parts = useRef<{ L: LeafletModule; map: LeafletMap; drawing: CodeDrawing; shapes: LayerGroup } | null>(null);
  const stopFollowing = useRef<(() => void) | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const seen = useInView(stage, { once: true, margin: '0px 0px -15% 0px' });
  const [mapReady, setMapReady] = useState(false);
  const [scope, setScope] = useState<Scope>('EG');
  const [view, setView] = useState<View>('country');
  const [placeIndex, setPlaceIndex] = useState(0);
  const [feed] = useState(() => new PlateFeed(PLACES[0]));
  const [flipped, setFlipped] = useState(false);
  const place = PLACES[placeIndex];

  useEffect(() => {
    let cancelled = false;
    let resize: ResizeObserver | null = null;
    (async () => {
      const L = await import('leaflet');
      const element = mapElement.current;
      if (cancelled || !element || parts.current) return;
      const map = createBaseMap(L, element, { interactive: false });
      parts.current = { L, map, drawing: new CodeDrawing(L, map), shapes: L.layerGroup().addTo(map) };
      // The map's box follows the row it sits in; Leaflet has to measure it again, or the point it
      // centres drifts off the middle of the box, away from the sight.
      resize = new ResizeObserver(() => map.invalidateSize());
      resize.observe(element);
      setMapReady(true);
    })();
    return () => {
      cancelled = true;
      resize?.disconnect();
      stopFollowing.current?.();
      parts.current?.map.remove();
      parts.current = null;
    };
  }, []);

  const pick = (index: number) => {
    setPlaceIndex(index);
    setView('town');
    setFlipped(false);
  };

  const chooseScope = (next: Scope) => {
    setScope(next);
    setFlipped(false);
    if (next === 'EG') {
      setView('country');
      return;
    }
    setView('region');
    if (PLACES[placeIndex].region !== next) setPlaceIndex(townsIn(next)[0]);
  };

  // Draw the view and fly to it. Every view but the country's is centred on the plate's square, so
  // the code the plate reads on the way lands on that square's code.
  useEffect(() => {
    const current = parts.current;
    if (!mapReady || !current) return;
    const { L, map, drawing, shapes } = current;
    const town = PLACES[placeIndex];
    const decoded = decodeLocationCode(town.code);
    if (!decoded) return;
    const point: LatLng = [decoded.latitude, decoded.longitude];
    shapes.clearLayers();
    let corners: LatLng[];
    let padding: [number, number];
    if (view === 'town') {
      const colour = REGION_COLOURS[decoded.region];
      L.polygon(areaOutline(decoded), { color: colour, weight: 2.5, fill: false, interactive: false }).addTo(shapes);
      L.polygon(spotOutline(decoded), { color: colour, weight: 2, fillColor: colour, fillOpacity: 0.7, interactive: false }).addTo(shapes);
      // Zoomed to fit the area, then centred on the square, so the square is as large as the area allows.
      corners = areaOutline(decoded);
      padding = [28, 28];
    } else {
      const regions = view === 'country' ? ALL_REGIONS : [decoded.region];
      for (const region of regions) {
        const colour = REGION_COLOURS[region];
        L.polygon(regionOutline(region), { color: colour, weight: 2, dashArray: '6 6', fillColor: colour, fillOpacity: 0.06, interactive: false }).addTo(shapes);
      }
      corners = regions.flatMap((region) => regionOutline(region));
      if (view === 'region') corners = centredOn(point, corners);
      padding = [16, 16];
    }
    const framed = drawing.framing(corners, padding, padding);
    const target = view === 'country' ? framed : { centre: point, zoom: framed.zoom };

    stopFollowing.current?.();
    if (drawing.isShowing(target)) {
      feed.land(town);
      return;
    }
    if (view === 'country' || reduce) {
      feed.land(town);
    } else {
      const follow = () => {
        const centre = map.getCenter();
        feed.follow(centre.lat, centre.lng);
      };
      const land = () => {
        stop();
        feed.land(town);
      };
      const stop = () => {
        window.clearTimeout(timer);
        map.off('move', follow);
        map.off('zoomend', land);
        stopFollowing.current = null;
      };
      // A flight ends with zoomend; a resize mid-flight only reports moveend, so it cannot land the
      // plate early. A flight that never reports its end still lands it.
      const timer = window.setTimeout(land, (FLIGHT_SECONDS + 2) * 1000);
      map.on('move', follow);
      map.on('zoomend', land);
      stopFollowing.current = stop;
    }
    drawing.fly(() => (reduce ? map.setView(target.centre, target.zoom, { animate: false }) : map.flyTo(target.centre, target.zoom, { duration: FLIGHT_SECONDS })), target);
  }, [mapReady, view, placeIndex, reduce, feed]);

  const where =
    view === 'town' ? `${place.town}, ${place.province}` : view === 'region' ? `the ${REGION_NAMES[place.region]} grid around ${place.town}` : 'Equatorial Guinea and its three grids';

  return (
    <section className="home-showcase" id="how-it-works" aria-labelledby="showcase-title">
      <div className="home-showcase-head">
        <Reveal>
          <h2 id="showcase-title">How it works</h2>
        </Reveal>
        <p>
          Pick a region or a town. As the map flies there, the plate keeps reading the code of the 5&nbsp;m square in the middle, then stops on a real square in that
          town. Scan its QR code and it opens that square&apos;s public check.
        </p>
      </div>

      <div className="showcase-controls">
        <LayoutGroup id="showcase-scopes">
          <div className="showcase-scopes" role="group" aria-label="Region">
            {SCOPES.map((option) => {
              const active = scope === option.key;
              return (
                <button key={option.key} type="button" aria-pressed={active} onClick={() => chooseScope(option.key)} style={{ '--scope': scopeColour(option.key) } as CSSProperties}>
                  {active ? (
                    <motion.span
                      layoutId="showcase-scope-mark"
                      className="showcase-scope-mark"
                      initial={false}
                      animate={{ backgroundColor: scopeColour(option.key) === 'var(--ink)' ? '#0d0d0d' : scopeColour(option.key) }}
                      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  ) : null}
                  <span className="showcase-scope-label">{option.label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
        <LayoutGroup id="showcase-towns">
          <div className="showcase-towns" role="group" aria-label="Town">
            {townsIn(scope).map((index) => {
              const active = placeIndex === index;
              return (
                <button key={PLACES[index].code} type="button" aria-pressed={active} onClick={() => pick(index)}>
                  {active ? (
                    <motion.span
                      layoutId="showcase-town-mark"
                      className="showcase-town-mark"
                      aria-hidden="true"
                      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 30 }}
                    />
                  ) : null}
                  {PLACES[index].town}
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      <div className="showcase-body">
        <div className="showcase-map-frame">
          <div className="showcase-map" ref={mapElement} role="img" aria-label={`Map of ${where}`} />
          {view === 'country' ? null : (
            <svg className="showcase-sight" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
              <path d="M16 1v9M16 22v9M1 16h9M22 16h9" />
            </svg>
          )}
        </div>
        <div ref={stage} className="showcase-plate">
          <div className="plate-holder">
            <AddressPlate place={place} feed={feed} ready={seen} flipped={flipped} onFlip={() => setFlipped((value) => !value)} />
          </div>
          <p className="showcase-plate-hint">{flipped ? 'Press it again to turn it back.' : 'Press the plate to turn it over and see what each part means.'}</p>
        </div>
      </div>
    </section>
  );
}
