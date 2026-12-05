import type { ReactNode } from 'react'
import { treeRows } from './tree'

type OrnamentKind = 'ball-red' | 'ball-gold' | 'ball-cream' | 'ball-teal' | 'cane' | 'flake' | 'star' | 'bell'

/** Where the decorations sit on each layer of branches, in % of that layer. Repeats for layers below the fourth. */
const ORNAMENTS: { kind: OrnamentKind; left: number; top: number }[][] = [
  [
    { kind: 'ball-red', left: 38, top: 62 },
    { kind: 'ball-gold', left: 60, top: 70 },
  ],
  [
    { kind: 'ball-cream', left: 22, top: 68 },
    { kind: 'star', left: 50, top: 40 },
    { kind: 'ball-teal', left: 76, top: 66 },
  ],
  [
    { kind: 'cane', left: 16, top: 66 },
    { kind: 'ball-red', left: 36, top: 52 },
    { kind: 'flake', left: 58, top: 74 },
    { kind: 'ball-gold', left: 82, top: 64 },
  ],
  [
    { kind: 'ball-teal', left: 12, top: 70 },
    { kind: 'bell', left: 32, top: 48 },
    { kind: 'ball-cream', left: 52, top: 72 },
    { kind: 'cane', left: 70, top: 50 },
    { kind: 'ball-red', left: 88, top: 70 },
  ],
]

/**
 * A layered Christmas tree: a star on a pointed top, drooping branch layers with a garland of lights and ornaments,
 * and a patterned pot. Cards are laid out in rows (see {@link treeRows}) on top of the branches, so however many there
 * are, none overlaps another and every one can be tapped; the tree just grows taller.
 */
export function ChristmasTree<T>({
  items,
  render,
  lights = 'on',
}: {
  items: T[]
  render: (item: T) => ReactNode
  /** Off while the tree waits for the reveal; 'turning-on' plays the moment it opens. */
  lights?: 'off' | 'turning-on' | 'on'
}) {
  const rows = treeRows(items)
  return (
    <div className={`tree lights-${lights}`} data-testid="christmas-tree">
      <TreeStar />
      {rows.map((row, index) => (
        <div
          key={index}
          className={`tier${index === 0 ? ' top' : ''}`}
          // --tier lets the lights come on from the top down when the tree opens.
          style={{ width: `${layerWidth(index, rows.length)}%`, ['--tier' as string]: Math.min(index, 8) }}
        >
          <Foliage top={index === 0} />
          <Garland flip={index % 2 === 1} top={index === 0} />
          {ORNAMENTS[index % ORNAMENTS.length].map((o, i) => (
            <span key={i} className="ornament" style={{ left: `${o.left}%`, top: `${o.top}%` }} aria-hidden="true">
              <Ornament kind={o.kind} />
            </span>
          ))}
          {row.map(render)}
        </div>
      ))}
      <TreePot />
    </div>
  )
}

/** The top three layers, holding at most three cards each. */
const TOP_WIDTHS = [46, 62, 76]
/** Narrowest a layer of four cards may be and still fit them side by side on a small phone. */
const FULL_ROW_MIN = 82

/**
 * Width of a layer in % of the tree. Every layer is wider than the one above and the bottom one is always the full
 * width, so the tree stays a cone however many cards make it tall: the four-card layers share the widening from
 * {@link FULL_ROW_MIN} to 100%.
 */
export function layerWidth(index: number, layers: number): number {
  if (index < TOP_WIDTHS.length && index < layers - 1) return TOP_WIDTHS[index]
  const first = Math.min(TOP_WIDTHS.length, layers - 1)
  const steps = layers - 1 - first
  if (steps <= 0) return 100
  return FULL_ROW_MIN + ((100 - FULL_ROW_MIN) * (index - first)) / steps
}

/** One layer of branches. Stretched to the layer's box, so it only holds shapes that may be squashed. */
function Foliage({ top }: { top: boolean }) {
  // Drooping branch tips along the bottom, a pointed tip at each side.
  const bottom = 'L100 84 Q94 78 88 90 Q81 80 73 94 Q63 84 50 97 Q37 84 27 94 Q19 80 12 90 Q6 78 0 84 Z'
  const outline = top ? `M50 0 ${bottom}` : `M36 0 H64 ${bottom}`
  return (
    <svg className="foliage" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="needles" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f7a4f" />
          <stop offset="1" stopColor="#164a33" />
        </linearGradient>
      </defs>
      <path d={outline} fill="url(#needles)" />
      {/* Darker underside of the branches, for depth. */}
      <path d={`M8 86 ${bottom.replace(/^L100 84/, 'L92 86')}`} fill="#0f3a27" opacity="0.55" />
      {/* Lighter needles near the edges. */}
      <path
        d={top ? 'M50 4 L22 70 M50 4 L78 70' : 'M38 4 L10 76 M62 4 L90 76'}
        stroke="#4f9a6a"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
        fill="none"
        opacity="0.6"
      />
    </svg>
  )
}

/** A string of lights swinging across the layer. Non-scaling stroke keeps the bulbs round when the layer stretches. */
function Garland({ flip, top }: { flip: boolean; top: boolean }) {
  // Both ends stay inside the branches: the top layer is pointed, so it is narrower where the garland starts.
  const d = top ? 'M28 46 Q50 70 72 46' : flip ? 'M20 48 Q50 26 80 50' : 'M20 44 Q50 74 80 46'
  return (
    <svg className="garland" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} stroke="#f3e3c3" strokeWidth="1.5" fill="none" vectorEffect="non-scaling-stroke" opacity="0.7" />
      <path
        d={d}
        stroke="#f6c453"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray="0 14"
        fill="none"
        vectorEffect="non-scaling-stroke"
        className="lights"
      />
    </svg>
  )
}

function Ornament({ kind }: { kind: OrnamentKind }) {
  switch (kind) {
    case 'cane':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20">
          <path d="M9 22 V8 a4 4 0 0 1 8 0" stroke="#f3e3c3" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path
            d="M9 22 V8 a4 4 0 0 1 8 0"
            stroke="#c0392b"
            strokeWidth="4"
            strokeDasharray="2.5 2.5"
            fill="none"
            strokeLinecap="butt"
          />
        </svg>
      )
    case 'flake':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" stroke="#f3e3c3" strokeWidth="1.8" strokeLinecap="round">
          <path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10" />
          <path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" fill="none" />
        </svg>
      )
    case 'star':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22">
          <path
            d="M12 1.5l3 7 7.5.6-5.7 5 1.8 7.4L12 17.6l-6.6 3.9 1.8-7.4-5.7-5 7.5-.6z"
            fill="#f6c453"
            stroke="#c98a1e"
            strokeWidth="1"
          />
        </svg>
      )
    case 'bell':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20">
          <path d="M6 17c1-2 1-5 1-7a5 5 0 0 1 10 0c0 2 0 5 1 7z" fill="#e8b04a" stroke="#a8741c" strokeWidth="1" />
          <rect x="5" y="16.5" width="14" height="2.5" rx="1.2" fill="#c0392b" />
          <circle cx="12" cy="20.5" r="1.8" fill="#a8741c" />
        </svg>
      )
    default: {
      const [base, band] = {
        'ball-red': ['#c0392b', '#f3e3c3'],
        'ball-gold': ['#e8b04a', '#c0392b'],
        'ball-cream': ['#f3e3c3', '#2a7f78'],
        'ball-teal': ['#2a7f78', '#f6c453'],
      }[kind]
      return (
        <svg viewBox="0 0 24 24" width="20" height="20">
          <rect x="10" y="1" width="4" height="3.5" rx="1" fill="#c9a24a" />
          <circle cx="12" cy="14" r="9" fill={base} />
          <path d="M3.3 12.5h17.4M3.6 16h16.8" stroke={band} strokeWidth="1.6" strokeDasharray="1.6 1.6" />
          <circle cx="8.5" cy="10.5" r="2.2" fill="#fff" opacity="0.35" />
        </svg>
      )
    }
  }
}

function TreeStar() {
  return (
    <div className="tree-star" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="52" height="52">
        <defs>
          <linearGradient id="star-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffe38a" />
            <stop offset="1" stopColor="#e7a524" />
          </linearGradient>
        </defs>
        <path
          d="M24 3l6 13.6 14.8 1.3-11.2 9.8 3.4 14.5L24 34.6l-13 7.6 3.4-14.5L3.2 17.9 18 16.6z"
          fill="url(#star-gold)"
          stroke="#b97d14"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M24 10l3.6 8.3 9 .8" stroke="#fff6d2" strokeWidth="1.5" fill="none" opacity="0.7" />
      </svg>
    </div>
  )
}

function TreePot() {
  return (
    <svg className="tree-pot" viewBox="0 0 120 64" width="120" height="64" aria-hidden="true">
      <rect x="50" y="0" width="20" height="14" fill="#5a3820" />
      <path d="M14 14h92l-8 46a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4z" fill="#a8322a" />
      <rect x="10" y="12" width="100" height="10" rx="3" fill="#7d241e" />
      {/* Folk-pattern band. */}
      <path d="M22 36 l6 -6 6 6 6 -6 6 6 6 -6 6 6 6 -6 6 6 6 -6 6 6 6 -6 6 6" stroke="#f3e3c3" strokeWidth="2.5" fill="none" />
      <path d="M26 48h68" stroke="#f6c453" strokeWidth="2" strokeDasharray="3 4" />
    </svg>
  )
}
