'use client';

import type { LayerGroup, Map as LeafletMap } from 'leaflet';
import { LayoutGroup, motion, useInView } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { REGION_NAMES, areaOutline, decodeLocationCode, regionOutline, spotOutline, type LatLng, type Region } from '../../lib/location-code';
import { useReducedMotion } from '../../lib/use-reduced-motion';
import { CodeDrawing, createBaseMap, type LeafletModule } from '../map-kit';
import { AddressPlate, PLACES, REGION_COLOURS, type PlateChange } from './AddressPlate';
import { Reveal } from './HomeSections';

type Scope = 'EG' | Region;

const SCOPES: { key: Scope; label: string }[] = [
  { key: 'EG', label: 'Equatorial Guinea' },
  { key: 'BI', label: REGION_NAMES.BI },
  { key: 'RM', label: REGION_NAMES.RM },
  { key: 'AN', label: REGION_NAMES.AN },
];

const ALL_REGIONS: Region[] = ['BI', 'RM', 'AN'];

// How long each plate stays before the next town in the region rolls in.
const TURN_MS = 4200;

function scopeColour(scope: Scope) {
  return scope === 'EG' ? 'var(--ink)' : REGION_COLOURS[scope];
}

function townsIn(scope: Scope) {
  return PLACES.flatMap((place, index) => (scope === 'EG' || place.region === scope ? [index] : []));
}

/**
 * How it works, shown before it is explained: a plate with a real code, and a map of where that
 * square is. The region buttons frame a grid on the map and the plate turns through the region's
 * towns on its own; a town button flies the map to that town's square and keeps the plate on it.
 * The map moves only when a button is pressed, so it never takes over the page scroll.
 */
export function PlateShowcase() {
  const reduce = useReducedMotion();
  const mapElement = useRef<HTMLDivElement>(null);
  const parts = useRef<{ L: LeafletModule; map: LeafletMap; drawing: CodeDrawing; shapes: LayerGroup; pins: LayerGroup } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const inView = useInView(stage, { margin: '0px 0px -15% 0px' });
  const [mapReady, setMapReady] = useState(false);
  const [seen, setSeen] = useState(false);
  const [scope, setScope] = useState<Scope>('EG');
  const [placeIndex, setPlaceIndex] = useState(0);
  const [pinned, setPinned] = useState(false);
  const [change, setChange] = useState<PlateChange>('turn');
  const [stamp, setStamp] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [pointed, setPointed] = useState(false);
  const place = PLACES[placeIndex];

  useEffect(() => {
    if (inView) setSeen(true);
  }, [inView]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import('leaflet');
      if (cancelled || !mapElement.current || parts.current) return;
      const map = createBaseMap(L, mapElement.current, { interactive: false });
      parts.current = { L, map, drawing: new CodeDrawing(L, map), shapes: L.layerGroup().addTo(map), pins: L.layerGroup().addTo(map) };
      setMapReady(true);
    })();
    return () => {
      cancelled = true;
      parts.current?.map.remove();
      parts.current = null;
    };
  }, []);

  const pick = (index: number) => {
    setPlaceIndex(index);
    setPinned(true);
    setChange('pick');
    setStamp((value) => value + 1);
    setFlipped(false);
  };

  const chooseScope = (next: Scope) => {
    setScope(next);
    setPinned(false);
    setFlipped(false);
    if (next !== 'EG' && PLACES[placeIndex].region !== next) {
      setPlaceIndex(townsIn(next)[0]);
      setChange('pick');
      setStamp((value) => value + 1);
    }
  };

  // The grids, or the chosen town's area and square, and the view that frames them.
  useEffect(() => {
    const current = parts.current;
    if (!mapReady || !current) return;
    const { L, map, drawing, shapes } = current;
    shapes.clearLayers();
    let corners: LatLng[];
    let padding: [number, number];
    if (pinned) {
      const decoded = decodeLocationCode(PLACES[placeIndex].code);
      if (!decoded) return;
      const colour = REGION_COLOURS[decoded.region];
      corners = areaOutline(decoded);
      L.polygon(corners, { color: colour, weight: 2.5, fill: false, interactive: false }).addTo(shapes);
      L.polygon(spotOutline(decoded), { color: colour, weight: 2, fillColor: colour, fillOpacity: 0.7, interactive: false }).addTo(shapes);
      padding = [28, 28];
    } else {
      const regions = scope === 'EG' ? ALL_REGIONS : [scope];
      for (const region of regions) {
        const colour = REGION_COLOURS[region];
        L.polygon(regionOutline(region), { color: colour, weight: 2, dashArray: '6 6', fillColor: colour, fillOpacity: 0.06, interactive: false }).addTo(shapes);
      }
      corners = regions.flatMap((region) => regionOutline(region));
      padding = [16, 16];
    }
    const view = drawing.framing(corners, padding, padding);
    if (drawing.isShowing(view)) return;
    drawing.fly(() => (reduce ? map.setView(view.centre, view.zoom, { animate: false }) : map.flyTo(view.centre, view.zoom, { duration: 1.2 })), view);
  }, [mapReady, scope, pinned, pinned ? placeIndex : -1, reduce]);

  // A square marker on every town in view; the town on the plate is the large one.
  useEffect(() => {
    const current = parts.current;
    if (!mapReady || !current) return;
    const { L, pins } = current;
    pins.clearLayers();
    for (const index of townsIn(scope)) {
      const town = PLACES[index];
      const decoded = decodeLocationCode(town.code);
      if (!decoded) continue;
      const active = index === placeIndex;
      const size = active ? 20 : 12;
      L.marker([decoded.latitude, decoded.longitude], {
        icon: L.divIcon({
          className: `showcase-pin${active ? ' is-active' : ''}`,
          html: `<span style="--pin:${REGION_COLOURS[town.region]}"></span>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        }),
        title: town.town,
        alt: town.town,
        zIndexOffset: active ? 100 : 0,
      })
        .on('click', () => pick(index))
        .addTo(pins);
    }
    // pick only sets state, so it does not need to be a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, scope, placeIndex]);

  // On its own, the plate turns through the towns of the region shown, while it is on screen and
  // nobody is pointing at it or has picked a town.
  useEffect(() => {
    if (reduce || pinned || flipped || pointed || !inView) return;
    const towns = townsIn(scope);
    if (towns.length < 2) return;
    const timer = window.setTimeout(() => {
      setPlaceIndex((current) => towns[(towns.indexOf(current) + 1) % towns.length]);
      setChange('turn');
    }, TURN_MS);
    return () => window.clearTimeout(timer);
  }, [reduce, pinned, flipped, pointed, inView, scope, placeIndex]);

  const where = pinned ? `${place.town}, ${place.province}` : scope === 'EG' ? 'Equatorial Guinea and its three grids' : `the ${REGION_NAMES[scope]} grid`;

  return (
    <section className="home-showcase" id="how-it-works" aria-labelledby="showcase-title">
      <div className="home-showcase-head">
        <Reveal>
          <h2 id="showcase-title">How it works</h2>
        </Reveal>
        <p>
          Pick a region or a town. The plate shows the code of a real 5 m square there, with its town and province, and its QR code opens the public check for that
          square.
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
        <div className="showcase-towns" role="group" aria-label="Town">
          {townsIn(scope).map((index) => {
            const town = PLACES[index];
            const active = pinned && placeIndex === index;
            return (
              <button key={town.code} type="button" aria-pressed={active} onClick={() => pick(index)} style={{ '--town': REGION_COLOURS[town.region] } as CSSProperties}>
                <motion.span
                  key={active ? `on-${stamp}` : 'off'}
                  className="showcase-town-swatch"
                  aria-hidden="true"
                  initial={active && !reduce ? { scale: 0.4, rotate: -90 } : false}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 16 }}
                />
                {town.town}
              </button>
            );
          })}
        </div>
      </div>

      <div className="showcase-body">
        <div className="showcase-map-frame">
          <div className="showcase-map" ref={mapElement} role="img" aria-label={`Map of ${where}`} />
        </div>
        <div ref={stage} className="showcase-plate" onPointerEnter={() => setPointed(true)} onPointerLeave={() => setPointed(false)}>
          <div className="plate-holder">
            <AddressPlate place={place} ready={seen} change={change} stamp={stamp} flipped={flipped} onFlip={() => setFlipped((value) => !value)} />
          </div>
          <p className="showcase-plate-hint">{flipped ? 'Press the plate to see its front again.' : 'Press the plate to see how its code reads.'}</p>
        </div>
      </div>
    </section>
  );
}
