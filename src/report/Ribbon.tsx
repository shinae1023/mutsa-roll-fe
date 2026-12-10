type Stop = readonly [offset: number, color: string]

/** Red satin across the ribbon: deep crimson hems, a bright pinkish-white streak of light down the middle. */
const SATIN: Stop[] = [
  [0, '#55060a'],
  [0.08, '#8e1016'],
  [0.3, '#c81d25'],
  [0.44, '#f2525a'],
  [0.5, '#ffd9d2'],
  [0.56, '#ff8a80'],
  [0.7, '#d6232a'],
  [0.9, '#7a0b10'],
  [1, '#55060a'],
]

function Gradient({ id, stops, x2 = 0, y2 = 1, x1 = 0, y1 = 0 }: { id: string; stops: Stop[]; x1?: number; y1?: number; x2?: number; y2?: number }) {
  return (
    <linearGradient id={id} x1={x1} y1={y1} x2={x2} y2={y2}>
      {stops.map(([offset, color]) => (
        <stop key={offset} offset={offset} stopColor={color} />
      ))}
    </linearGradient>
  )
}

/** The bow tied on top (a picture), placed so that its knot sits on the band, a little above the middle. */
const BOW = { href: '/report/bow.png', width: 170, height: 142, x: 67, y: 72 }

/**
 * The gift ribbon round the envelope: one red satin band across with a soft shadow on the paper, and a red bow tied on
 * it. Band and bow are groups of their own, so that 확인하기 can untie it (see arrival.css).
 */
export function Ribbon() {
  return (
    <svg className="rp-ribbon" viewBox="0 0 300 200" aria-hidden="true">
      <defs>
        <Gradient id="rp-red-band" stops={SATIN} />
        {/* The weave: hair-thin lines, barely there. */}
        <pattern id="rp-weave" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="3" height="0.7" fill="#fff" opacity="0.04" />
        </pattern>
        <clipPath id="rp-env-clip">
          <rect width="300" height="200" rx="9" />
        </clipPath>
        <filter id="rp-soft-shadow" x="-10%" y="-60%" width="120%" height="220%">
          <feGaussianBlur stdDeviation="2.6" />
        </filter>
        <filter id="rp-bow-shadow" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="4" stdDeviation="3.4" floodColor="#3a0a06" floodOpacity="0.45" />
        </filter>
      </defs>

      <g className="rp-band" clipPath="url(#rp-env-clip)">
        <rect x="-4" y="104" width="308" height="24" fill="#3a0a06" opacity="0.4" filter="url(#rp-soft-shadow)" />
        <rect x="0" y="100" width="300" height="24" fill="url(#rp-red-band)" />
        <rect x="0" y="100" width="300" height="24" fill="url(#rp-weave)" />
        <path d="M0 101.3H300M0 122.7H300" stroke="#4a0408" strokeWidth="0.7" opacity="0.6" />
      </g>

      <g className="rp-bow" filter="url(#rp-bow-shadow)">
        <image href={BOW.href} x={BOW.x} y={BOW.y} width={BOW.width} height={BOW.height} preserveAspectRatio="xMidYMid meet" />
      </g>

      {/* A glint or two of light on the satin. */}
      <g className="rp-glints" fill="#fffdf6">
        <path className="rp-glint-star" d="M82 66l1.2 3.3 3.3 1.2-3.3 1.2-1.2 3.3-1.2-3.3-3.3-1.2 3.3-1.2Z" />
        <path className="rp-glint-star b" d="M220 67l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1Z" />
        <path className="rp-glint-star c" d="M40 108l0.9 2.3 2.3 0.9-2.3 0.9-0.9 2.3-0.9-2.3-2.3-0.9 2.3-0.9Z" />
      </g>
    </svg>
  )
}
