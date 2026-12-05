import { useState } from 'react'
import { CLUB_NAME, EVENTS, REPORT_YEAR, STATS } from './content'
import { commitsLine, OPENING_MS, openingLines } from './logic'
import { CountUp, Letters, TapZones, useArrowKeys, useStory } from './story'
import { Burst, vars } from './ui'
import './opening.css'

const GIT_LINES = [
  'feat: 첫 화면 만들기',
  'fix: 밤샘 디버깅 끝',
  'chore: 의존성 정리',
  'feat: 로그인 붙이기',
  'fix: 오타 수정 (또...)',
  'style: 버튼 1px 옮김',
  'feat: 데모데이 준비 완료',
  'docs: README 채우기',
  'refactor: 다시 짜 봤어요',
  'fix: 진짜 마지막 수정',
]

/** Numbers count up after this long, for this long; the sparkles burst as they land. */
const COUNT_DELAY_MS = 150
const COUNT_MS = 1300
const COUNTED_MS = COUNT_DELAY_MS + COUNT_MS
const COMMITS_COUNT_MS = 1500

/** The year in numbers, Spotify Wrapped style: each slide its own colors and type, numbers counting up. */
export default function Opening({ onDone }: { onDone: () => void }) {
  const lines = openingLines(STATS)
  const [durations] = useState(() => lines.map(() => OPENING_MS))
  const [held, setHeld] = useState(false)
  const story = useStory({ durations, paused: held, onEnd: onDone })
  useArrowKeys(() => story.go(-1), () => story.go(1))
  const commits = commitsLine(STATS.commits)
  const i = story.index

  return (
    <section
      className={`rp-phase rp-story rp-opening s-${i}${held ? ' is-held' : ''}`}
      aria-label={`${REPORT_YEAR} 돌아보기`}
      data-testid="story"
      data-current={i}
      data-count={durations.length}
    >
      <div className="rp-open-bg" key={`bg-${i}`} aria-hidden="true" />
      <div className="rp-open-aurora" key={`aurora-${i}`} aria-hidden="true" />
      <div className="rp-story-top">
        <div className="rp-story-head">
          <span className="rp-story-label">
            {REPORT_YEAR} 멋사 연말 보고서
          </span>
          <button type="button" className="rp-text-button" onClick={onDone}>
            건너뛰기
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite" data-testid="story-text">
        {lines[i]}
      </p>
      <div className="rp-open-slide" key={i} aria-hidden="true">
        {i === 0 && (
          <>
            <p className="rp-kicker">{CLUB_NAME}</p>
            <p className="rp-headline rp-drop rp-foil-letters">
              <Letters text="올해 우리는" step={90} />
            </p>
          </>
        )}
        {i === 2 && (
          <>
            <div className="rp-number">
              <p className="rp-big rp-pop rp-foil">
                <CountUp value={STATS.meetings} />
              </p>
              <Burst delay={COUNTED_MS} reach={130} />
            </div>
            <p className="rp-line rp-rise">번 모였고</p>
          </>
        )}
        {i === 1 && (
          <>
            <div className="rp-number">
              <p className="rp-big rp-pop rp-foil">
                <CountUp value={STATS.babyLions} />
              </p>
              <Burst delay={COUNTED_MS} reach={130} />
            </div>
            <p className="rp-line rp-rise">
              명의 아기사자가
              <br />
              들어왔고 <span className="rp-bounce">🦁</span>
            </p>
          </>
        )}
        {i === 3 && (
          <>
            <div className="rp-gitlog">
              {[...GIT_LINES, ...GIT_LINES].map((line, k) => (
                <span key={k}>
                  <b>{(0x9f3a1c + k * 0x1b7d3).toString(16).slice(0, 7)}</b> {line}
                </span>
              ))}
            </div>
            <p className="rp-line small rp-rise">커밋</p>
            <div className="rp-number">
              <p className="rp-big rp-pop rp-foil" style={vars({ '--len': commits.figure === null ? 2 : commits.figure.toLocaleString('ko-KR').length })}>
                {commits.figure === null ? '수백' : <CountUp value={commits.figure} duration={COMMITS_COUNT_MS} />}
              </p>
              <Burst delay={COUNT_DELAY_MS + COMMITS_COUNT_MS} reach={150} rays={16} />
            </div>
            <p className="rp-line rp-rise">개를 남겼어요</p>
          </>
        )}
        {i === 4 && (
          <>
            <div className="rp-fan">
              {[EVENTS[0], EVENTS[3], EVENTS[5]].filter(Boolean).map((event, k) => (
                <span key={event.slug} className="rp-fan-card" style={vars({ '--k': k })}>
                  {event.photos[0] && <img src={event.photos[0]} alt="" decoding="async" />}
                </span>
              ))}
            </div>
            <p className="rp-headline small rp-foil-letters">
              <Letters text="그 순간들을" step={70} />
              <br />
              <Letters text="모아봤어요" step={70} className="later" />
            </p>
          </>
        )}
      </div>
      <TapZones onPrev={() => story.go(-1)} onNext={() => story.go(1)} onHold={setHeld} />
    </section>
  )
}
