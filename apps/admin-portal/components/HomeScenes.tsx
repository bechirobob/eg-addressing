import type { CSSProperties } from 'react';

// Photo scenes for the homepage. Each scene is one SVG: the photograph and the overlay share a
// viewBox and scale together with `slice`, so a mark drawn round a door stays on that door at
// every screen width. The motion lives in globals.css; with reduced motion the finished frame shows.

type Gate = {
  /** Rectangle round the entrance, in photo pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  code: string;
};

const PLATE_PAD_X = 0.55;
const PLATE_PAD_Y = 0.42;
// Width of one character of the code, as a share of the font size. textLength pins the code to
// this width (spacing only, the glyphs keep their shape), so the plate fits without measuring
// text in the browser.
const CHAR_WIDTH = 0.6;
// Space between the code plate and the top of the mark, as a share of the font size.
const PLATE_GAP = 0.36;
// Opening reveal: square tiles in the hero colour cover the photo and shrink away in a ripple
// that starts at the marked homes, so the street assembles square by square.
const TILE = 128;
const RIPPLE_MS_PER_PX = 0.8;
const RIPPLE_JITTER_MS = 140;

function revealTiles(size: [number, number], view: [number, number, number, number], gates: Gate[]) {
  const left = Math.min(...gates.map((gate) => gate.x));
  const right = Math.max(...gates.map((gate) => gate.x + gate.w));
  const top = Math.min(...gates.map((gate) => gate.y));
  const bottom = Math.max(...gates.map((gate) => gate.y + gate.h));
  const centre = [(left + right) / 2, (top + bottom) / 2];
  const tiles: { x: number; y: number; delay: number }[] = [];
  for (let y = 0; y < size[1]; y += TILE) {
    if (y + TILE <= view[1] || y >= view[1] + view[3]) continue;
    for (let x = 0; x < size[0]; x += TILE) {
      if (x + TILE <= view[0] || x >= view[0] + view[2]) continue;
      const distance = Math.hypot(x + TILE / 2 - centre[0], y + TILE / 2 - centre[1]);
      // A fixed pseudo-random offset per tile keeps the ripple from looking mechanical, and keeps
      // server and browser output identical.
      const jitter = (((x * 31 + y * 17) % 97) / 97) * RIPPLE_JITTER_MS;
      tiles.push({ x, y, delay: Math.round(distance * RIPPLE_MS_PER_PX + jitter) });
    }
  }
  return tiles;
}

function CodePlate({ gate, fontSize, photoWidth }: { gate: Gate; fontSize: number; photoWidth: number }) {
  const [region, area, spot] = gate.code.split('-');
  const textWidth = gate.code.length * CHAR_WIDTH * fontSize;
  const padX = fontSize * PLATE_PAD_X;
  const padY = fontSize * PLATE_PAD_Y;
  const width = textWidth + padX * 2;
  const height = fontSize + padY * 2;
  // Centred over its gate, but never closer to the photo's edge than its own padding: a gate near
  // the edge gets a plate that slides inward instead of one cut off by the frame.
  const x = Math.min(Math.max(gate.x + gate.w / 2 - width / 2, padX), photoWidth - width - padX);
  const y = gate.y - fontSize * PLATE_GAP - height;
  return (
    <g className="scene-plate">
      <rect x={x} y={y} width={width} height={height} rx={fontSize * 0.14} />
      <text x={x + padX} y={y + padY + fontSize * 0.8} fontSize={fontSize} textLength={textWidth} lengthAdjust="spacing">
        <tspan className="scene-part-region">{region}</tspan>
        <tspan className="scene-part-dash">-</tspan>
        <tspan className="scene-part-area">{area}</tspan>
        <tspan className="scene-part-dash">-</tspan>
        <tspan className="scene-part-spot">{spot}</tspan>
      </text>
    </g>
  );
}

export function GateScene({
  src,
  size,
  view,
  align = 'xMidYMid',
  origin,
  fontSize,
  gates,
  className,
}: {
  src: string;
  /** The photo's own width and height in pixels. */
  size: [number, number];
  /** Part of the photo this scene frames: x, y, width, height in photo pixels. */
  view: [number, number, number, number];
  align?: 'xMidYMid' | 'xMaxYMid';
  /** Point the slow zoom grows from, in photo pixels. */
  origin: [number, number];
  fontSize: number;
  gates: Gate[];
  className: string;
}) {
  return (
    <svg className={className} viewBox={view.join(' ')} preserveAspectRatio={`${align} slice`} aria-hidden="true" focusable="false">
      <g className="scene-drift" style={{ transformOrigin: `${origin[0]}px ${origin[1]}px` }}>
        <image href={src} width={size[0]} height={size[1]} />
        {revealTiles(size, view, gates).map((tile) => (
          <rect
            key={`${tile.x}-${tile.y}`}
            className="scene-tile"
            x={tile.x}
            y={tile.y}
            width={TILE}
            height={TILE}
            style={{ '--delay': `${tile.delay}ms` } as CSSProperties}
          />
        ))}
        {gates.map((gate, index) => (
          <g key={gate.code} className="scene-gate" style={{ '--gate': index } as CSSProperties}>
            {/* The mark takes the spot colour; the light casing under it keeps the blue readable
                on the pale wall and on the dark gate alike. */}
            <rect className="scene-mark-casing" x={gate.x} y={gate.y} width={gate.w} height={gate.h} pathLength={1} />
            <rect className="scene-mark" x={gate.x} y={gate.y} width={gate.w} height={gate.h} pathLength={1} />
            <CodePlate gate={gate} fontSize={fontSize} photoWidth={size[0]} />
          </g>
        ))}
      </g>
    </svg>
  );
}

export type { Gate };

/**
 * A photo with a blank address plate: the view eases in on the plate and the code appears on it
 * one part at a time, then eases back out. The plate box is in photo pixels; the code is written
 * between the plate's two screws.
 */
export function PlateScene({
  src,
  size,
  plate,
  code,
  label,
  className,
}: {
  src: string;
  size: [number, number];
  /** The plate's white field: its left, right, top and bottom edges, in photo pixels. */
  plate: { left: number; right: number; top: number; bottom: number };
  code: string;
  label: string;
  className: string;
}) {
  const [region, area, spot] = code.split('-');
  const width = plate.right - plate.left;
  const height = plate.bottom - plate.top;
  const centreX = (plate.left + plate.right) / 2;
  const centreY = (plate.top + plate.bottom) / 2;
  // As on a printed plate: region and area on the first line, the spot larger beneath them.
  const headLength = width * 0.88;
  const headSize = headLength / ((region.length + area.length + 2) * CHAR_WIDTH);
  const spotSize = Math.min(headSize * 1.35, height * 0.42);
  const part = (index: number) => ({ '--part': index }) as CSSProperties;
  return (
    <div className={className}>
      <svg viewBox={`0 0 ${size[0]} ${size[1]}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label}>
        <g className="plate-zoom" style={{ transformOrigin: `${centreX}px ${centreY}px` }}>
          <image href={src} width={size[0]} height={size[1]} />
          <text className="scene-plate-code" x={centreX - headLength / 2} y={plate.top + height * 0.4} fontSize={headSize} textLength={headLength} lengthAdjust="spacing">
            <tspan className="plate-part scene-part-region" style={part(0)}>
              {region}
            </tspan>
            <tspan className="plate-part scene-part-dash" style={part(1)}>
              -
            </tspan>
            <tspan className="plate-part scene-part-area" style={part(1)}>
              {area}
            </tspan>
            <tspan className="plate-part scene-part-dash" style={part(2)}>
              -
            </tspan>
          </text>
          <text className="scene-plate-code" x={centreX} y={plate.top + height * 0.85} fontSize={spotSize} textAnchor="middle">
            <tspan className="plate-part scene-part-spot" style={part(2)}>
              {spot}
            </tspan>
          </text>
        </g>
      </svg>
    </div>
  );
}
