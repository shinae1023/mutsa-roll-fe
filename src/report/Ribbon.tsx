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
/** A loop, lit from above: the light along its top curve, crimson shadow underneath. */
const LOOP: Stop[] = [
  [0, '#ff9e94'],
  [0.22, '#ec3a41'],
  [0.55, '#bc1820'],
  [0.85, '#850c12'],
  [1, '#5e070b'],
]
/** The back of the ribbon, inside a loop or where a tail turns over. */
const BACK: Stop[] = [
  [0, '#4a0408'],
  [0.55, '#7a0b10'],
  [1, '#a3141b'],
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

/** One loop of the bow: its satin body, the shadowed ribbon coming back underneath, the dark inside, the light. */
function Loop({ className, body, under, inside, light, glow }: { className: string; body: string; under: string; inside: string; light: string; glow: string }) {
  return (
    <g className={`rp-loop ${className}`}>
      <path d={body} fill="url(#rp-red-loop)" />
      <path d={under} fill="#6e080d" opacity="0.5" />
      <path d={inside} fill="url(#rp-red-inside)" />
      <path d={light} fill="none" stroke="#ffc9c1" strokeWidth="3.2" strokeLinecap="round" opacity="0.65" />
      <path d={glow} fill="none" stroke="#fff4f1" strokeWidth="1.1" strokeLinecap="round" opacity="0.8" />
    </g>
  )
}

/**
 * The gift ribbon round the envelope, a classic glossy red satin bow: one band across with a soft shadow on the
 * paper, two big loops flaring up and two smaller ones in front, a tight little knot, and two long swallowtail tails
 * with a twist, a gold medallion with the lion hanging between them. Each part is its own group, so that 확인하기 can
 * untie it (see arrival.css).
 */
export function Ribbon() {
  return (
    <svg className="rp-ribbon" viewBox="0 0 300 200" aria-hidden="true">
      <defs>
        <Gradient id="rp-red-band" stops={SATIN} />
        <Gradient id="rp-red-across" stops={SATIN} x2={1} y2={0} />
        <Gradient id="rp-red-tail" stops={SATIN} x2={1} y2={0.3} />
        <Gradient id="rp-red-loop" stops={LOOP} x1={0.3} x2={0.45} />
        <Gradient id="rp-red-back" stops={BACK} x2={1} y2={1} />
        <radialGradient id="rp-red-inside" cx="0.4" cy="0.45" r="0.7">
          <stop offset="0" stopColor="#3a0306" />
          <stop offset="0.65" stopColor="#6a070c" />
          <stop offset="1" stopColor="#9c121a" />
        </radialGradient>
        <radialGradient id="rp-knot-shade" cx="0.5" cy="0.5" r="0.62">
          <stop offset="0.5" stopColor="#3a0306" stopOpacity="0" />
          <stop offset="1" stopColor="#3a0306" stopOpacity="0.6" />
        </radialGradient>
        <radialGradient id="rp-medal" cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#fff6d6" />
          <stop offset="0.4" stopColor="#e2c27c" />
          <stop offset="0.8" stopColor="#a47f37" />
          <stop offset="1" stopColor="#6e521f" />
        </radialGradient>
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

      <g filter="url(#rp-bow-shadow)">
        <g className="rp-tail rp-tail-l">
          <path d="M145 119L155 121C148 136 140 150 131 160L119 154C129 144 138 132 145 119Z" fill="url(#rp-red-tail)" />
          <path d="M119 154L131 160L128 169L114 164Z" fill="url(#rp-red-back)" />
          <path d="M114 164L128 169C122 182 116 196 112 210L106 200L97 206C103 191 108 177 114 164Z" fill="url(#rp-red-tail)" />
          <path d="M120 154.4L130.4 159.6" stroke="#3a0306" strokeWidth="0.8" opacity="0.7" />
          <path d="M124 166C119 178 114 190 110 201" stroke="#ffd2cb" strokeWidth="1.2" strokeLinecap="round" opacity="0.45" />
        </g>
        <g className="rp-tail rp-tail-r">
          <path d="M151 121L160 118C166 132 174 146 184 156L172 162C163 151 156 137 151 121Z" fill="url(#rp-red-tail)" />
          <path d="M172 162L184 156L190 164L177 170Z" fill="url(#rp-red-back)" />
          <path d="M177 170L190 164C195 178 200 191 205 205L196 200L192 210C187 196 182 183 177 170Z" fill="url(#rp-red-tail)" />
          <path d="M172.6 161.4L183.4 156.4" stroke="#3a0306" strokeWidth="0.8" opacity="0.7" />
          <path d="M184 169C188 180 192 191 196 201" stroke="#ffd2cb" strokeWidth="1.2" strokeLinecap="round" opacity="0.45" />
        </g>

        <g className="rp-medal">
          <path d="M150 122V137" stroke="#c9a560" strokeWidth="1.3" />
          <circle cx="150" cy="147" r="10.5" fill="url(#rp-medal)" />
          <circle cx="150" cy="147" r="8.3" fill="none" stroke="#7a5a22" strokeWidth="0.8" opacity="0.8" />
          <circle cx="150" cy="147" r="9.4" fill="none" stroke="#fff3cf" strokeWidth="0.45" opacity="0.7" strokeDasharray="1.1 1.3" />
          <text x="150" y="150.6" textAnchor="middle" fontSize="9.5">
            🦁
          </text>
        </g>

        <Loop
          className="rp-loop-l"
          body="M148 108C128 88 98 62 76 64C56 66 52 90 66 104C80 117 112 118 140 114Z"
          under="M66 104C80 117 112 118 140 114L146 110C120 113 92 112 74 101C68 97 64 92 63 88C62 95 63 100 66 104Z"
          inside="M72 92C70 80 80 74 92 76C108 80 126 94 138 107C118 108 96 106 84 102C77 100 73 97 72 92Z"
          light="M145 105C127 88 102 69 80 69C68 69 61 77 60 87"
          glow="M136 96C120 83 104 73 88 72"
        />
        <Loop
          className="rp-loop-r"
          body="M152 108C173 87 204 63 226 66C246 69 249 92 235 105C221 117 189 118 160 114Z"
          under="M235 105C221 117 189 118 160 114L154 110C180 113 208 112 226 101C232 97 236 92 237 88C238 95 238 100 235 105Z"
          inside="M229 93C230 81 220 75 208 77C192 81 174 95 162 107C182 108 204 106 216 102C223 100 228 97 229 93Z"
          light="M155 105C173 87 200 70 222 70C234 70 240 78 241 87"
          glow="M164 96C180 83 197 74 213 73"
        />
        <Loop
          className="rp-loop-il"
          body="M147 113C134 104 114 96 100 100C88 104 88 120 100 126C112 131 132 124 147 117Z"
          under="M100 126C112 131 132 124 147 117L146 115C132 120 116 125 105 122C98 120 93 116 92 112C92 119 95 123 100 126Z"
          inside="M96 112C96 105 103 102 110 103C120 105 132 110 140 114C130 117 116 121 106 120C100 119 96 116 96 112Z"
          light="M145 111C132 104 114 98 103 102C96 104 93 109 93 114"
          glow="M138 106C128 101 117 99 108 100"
        />
        <Loop
          className="rp-loop-ir"
          body="M153 113C166 103 187 96 201 101C213 106 212 121 200 127C188 131 167 123 153 117Z"
          under="M200 127C188 131 167 123 153 117L154 115C168 120 184 125 195 122C202 120 207 116 208 112C208 119 205 123 200 127Z"
          inside="M205 113C205 106 198 102 191 103C181 105 168 110 160 114C170 117 184 121 194 120C200 119 205 117 205 113Z"
          light="M155 111C168 103 186 98 198 102C205 105 208 110 207 115"
          glow="M162 106C172 101 183 99 192 100"
        />

        <g className="rp-knot">
          {/* A tight little cylinder of ribbon, pinched at top and bottom. */}
          <path d="M143 102C147 100 153 100 157 102C159 107 159 118 157 123C153 125 147 125 143 123C141 118 141 107 143 102Z" fill="url(#rp-red-across)" />
          <path d="M143 102C147 100 153 100 157 102C159 107 159 118 157 123C153 125 147 125 143 123C141 118 141 107 143 102Z" fill="url(#rp-knot-shade)" />
          <path d="M143.4 103.8C147.6 106 152.4 106 156.6 103.8M143.4 121.4C147.6 119.2 152.4 119.2 156.6 121.4" fill="none" stroke="#3a0306" strokeWidth="0.9" opacity="0.6" />
          <path d="M150.4 105.5V119.5" stroke="#fff1ee" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        </g>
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
