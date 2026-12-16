'use client';

import { motion } from 'motion/react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { REGION_NAMES, decodeLocationCode, encodeLocationCode, type Region } from '../../lib/location-code';
import { ease } from '../../lib/motion';
import { createQrSvg } from '../../lib/qr';
import { useReducedMotion } from '../../lib/use-reduced-motion';
import { Emblem } from '../Emblem';

export type Place = { code: string; town: string; province: string; region: Region };

// Codes of real 5 m squares, encoded from each town's coordinates; the town and province of every
// square were checked against OpenStreetMap's reverse lookup.
export const PLACES: Place[] = [
  { code: 'BI-CPGY-5586', town: 'Malabo', province: 'Bioko Norte', region: 'BI' },
  { code: 'RM-PEVD-1357', town: 'Bata', province: 'Litoral', region: 'RM' },
  { code: 'RM-SJVJ-1181', town: 'Ebebiyín', province: 'Kié-Ntem', region: 'RM' },
  { code: 'RM-KSEG-2376', town: 'Mongomo', province: 'Wele-Nzas', region: 'RM' },
  { code: 'RM-HPGN-9398', town: 'Evinayong', province: 'Centro Sur', region: 'RM' },
  { code: 'AN-AHVV-5969', town: 'San Antonio de Palé', province: 'Annobón', region: 'AN' },
];

// One colour from the flag for each of the three grids, so a region reads the same on its button
// and on the map.
export const REGION_COLOURS: Record<Region, string> = { BI: '#0073ce', RM: '#1f7a3e', AN: '#e32118' };

/** What the plate reads: a town's code at rest, or the square under the middle of a moving map. */
export type PlateReading = { code: string | null; name: string; detail: string; moving: boolean };

// Shown in place of a code while the middle of the map is over no grid.
const NO_CODE = '··-····-····';

function restingOn(place: Place): PlateReading {
  return { code: place.code, name: place.town, detail: place.province, moving: false };
}

/**
 * Feeds the plate while the map moves: follow() on every frame of a flight, land() when it settles.
 * Only the code and place line listen, so a flight re-renders a dozen characters, not the page.
 */
export class PlateFeed {
  private reading: PlateReading;
  private readonly listeners = new Set<() => void>();

  constructor(place: Place) {
    this.reading = restingOn(place);
  }

  get = () => this.reading;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  follow(latitude: number, longitude: number) {
    const code = encodeLocationCode(latitude, longitude);
    const region = code ? (code.slice(0, 2) as Region) : null;
    this.set({ code, name: region ? `${REGION_NAMES[region]} grid` : 'Outside the grids', detail: '', moving: true });
  }

  land(place: Place) {
    this.set(restingOn(place));
  }

  private set(next: PlateReading) {
    const now = this.reading;
    if (now.code === next.code && now.name === next.name && now.detail === next.detail && now.moving === next.moving) return;
    this.reading = next;
    for (const listener of this.listeners) listener();
  }
}

function useReading(feed: PlateFeed) {
  return useSyncExternalStore(feed.subscribe, feed.get, feed.get);
}

/**
 * Characters in fixed slots. They rise into place the first time the plate is seen; after that a
 * character changes the moment the square under the map does, with nothing animating in the way.
 */
function Slots({ text, className, parts, shown, delay }: { text: string; className: string; parts: string[]; shown: boolean; delay: number }) {
  const reduce = useReducedMotion();
  return (
    <span className={className}>
      {Array.from(text).map((char, index) => (
        <span key={index} className={`plate-slot ${parts[index] ?? ''}`}>
          <motion.span
            initial={reduce ? false : { y: '110%' }}
            animate={{ y: shown ? '0%' : '110%' }}
            transition={reduce ? { duration: 0 } : { duration: 0.5, ease: ease.settle, delay: delay + index * 0.05 }}
          >
            {char}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/** The colour class of each character of a code, so every part keeps its colour on the plate. */
const CHARACTER_PARTS = ['region', 'region', 'dash', 'area', 'area', 'area', 'area', 'dash', 'spot', 'spot', 'spot', 'spot'].map((part) => `code-part-${part}`);

function PlateCode({ feed, shown }: { feed: PlateFeed; shown: boolean }) {
  const { code } = useReading(feed);
  const text = code ?? NO_CODE;
  return (
    <p className="plate-code">
      <Slots className="plate-code-head" text={text.slice(0, 8)} parts={CHARACTER_PARTS.slice(0, 8)} shown={shown} delay={0.35} />
      <Slots className="plate-code-spot" text={text.slice(8)} parts={CHARACTER_PARTS.slice(8)} shown={shown} delay={0.6} />
    </p>
  );
}

function PlatePlace({ feed }: { feed: PlateFeed }) {
  const { name, detail } = useReading(feed);
  return (
    <p className="plate-place">
      <b>{name}</b>
      {/* A space keeps the second line when there is no province, so the plate never changes height. */}
      <span>{detail || '\u00a0'}</span>
    </p>
  );
}

function PlateQr({ feed, place }: { feed: PlateFeed; place: Place }) {
  const reduce = useReducedMotion();
  const { moving } = useReading(feed);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const qr = useMemo(() => (origin ? createQrSvg(`${origin}/issue?code=${place.code}`, { margin: 1, title: `Public check for ${place.code}` }) : ''), [origin, place.code]);
  // The QR code belongs to the square the plate lands on, so it waits for the landing.
  return (
    <motion.span className="plate-qr-code" animate={{ opacity: moving ? 0 : 1 }} transition={{ duration: reduce ? 0 : 0.2 }} dangerouslySetInnerHTML={{ __html: qr }} />
  );
}

function PlateFront({ place, feed, shown }: { place: Place; feed: PlateFeed; shown: boolean }) {
  return (
    <div className="plate-face plate-front">
      <div className="plate-head">
        <Emblem height={56} />
        <span className="plate-flag">
          <img src="/brand/eg-coat-of-arms-base.svg" alt="" />
        </span>
      </div>
      <p className="plate-country" lang="es">
        República de Guinea Ecuatorial
      </p>
      <span className="plate-rule" />
      <PlateCode feed={feed} shown={shown} />
      <span className="plate-rule" />
      <div className="plate-foot">
        <PlatePlace feed={feed} />
        <span className="plate-qr">
          <PlateQr feed={feed} place={place} />
          <span lang="es">Verificación</span>
        </span>
      </div>
      <span className="plate-screw plate-screw-left" />
      <span className="plate-screw plate-screw-right" />
    </div>
  );
}

/** The back of the plate: the same code read part by part. */
function PlateBack({ place }: { place: Place }) {
  const decoded = decodeLocationCode(place.code);
  if (!decoded) return null;
  const rows = [
    { part: decoded.region, kind: 'region', meaning: `The ${REGION_NAMES[decoded.region]} grid, one of the country's three` },
    { part: decoded.area, kind: 'area', meaning: 'One 500 m area of that grid' },
    { part: decoded.spot.slice(0, 2), kind: 'row', meaning: 'The row of 5 m squares, counted from the south edge of the area' },
    { part: decoded.spot.slice(2), kind: 'column', meaning: 'The column, counted from the west edge' },
  ];
  return (
    <div className="plate-face plate-back">
      <p className="plate-back-title">
        <span className="code-part-region">{decoded.region}</span>
        <span className="code-part-dash">-</span>
        <span className="code-part-area">{decoded.area}</span>
        <span className="code-part-dash">-</span>
        <span className="code-part-spot">{decoded.spot}</span>
      </p>
      <dl className="plate-back-parts">
        {rows.map((row) => (
          <div key={row.part + row.meaning}>
            <dt className={`code-part-${row.kind}`}>{row.part}</dt>
            <dd>{row.meaning}</dd>
          </div>
        ))}
      </dl>
      <p className="plate-back-place">
        One 5 m square in {place.town}, {place.province}.
      </p>
      <span className="plate-screw plate-screw-left" />
      <span className="plate-screw plate-screw-right" />
    </div>
  );
}

/**
 * The plate an approved address can carry. It wipes in the first time it is seen, with the code
 * rising into its slots, and from then on reads whatever the map is moving over. Pressing it turns
 * it over to show how the code reads.
 */
export function AddressPlate({ place, feed, ready, flipped, onFlip }: { place: Place; feed: PlateFeed; ready: boolean; flipped: boolean; onFlip: () => void }) {
  const reduce = useReducedMotion();
  const shown = ready || reduce;
  return (
    <motion.button
      type="button"
      className="address-plate"
      aria-pressed={flipped}
      aria-label={`Address plate for ${place.code}, ${place.town}, ${place.province}. ${flipped ? 'Turn back to the front' : 'Turn over to see how the code reads'}`}
      onClick={onFlip}
      initial={reduce ? false : { clipPath: 'inset(0 100% 0 0)' }}
      animate={shown ? { clipPath: 'inset(0 0% 0 0)' } : undefined}
      transition={{ duration: 0.8, ease: ease.wipe }}
    >
      <motion.span
        className="plate-card"
        initial={false}
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={reduce ? { duration: 0 } : { duration: 0.7, ease: ease.settle }}
      >
        <PlateFront place={place} feed={feed} shown={shown} />
        <PlateBack place={place} />
      </motion.span>
    </motion.button>
  );
}
