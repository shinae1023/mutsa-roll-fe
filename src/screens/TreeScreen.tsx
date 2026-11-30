import { useEffect, useMemo, useRef, useState } from 'react'
import { getReveal, getTree } from '../api'
import { ChristmasTree } from '../ChristmasTree'
import { Status, useLoad } from '../components'
import { formatRemaining, formatRevealAt } from '../countdown'
import { load, save } from '../storage'
import { STATIONERY, type ReceivedCard } from '../types'

const POLL_MS = 20_000

export default function TreeScreen({ memberId }: { memberId: number }) {
  const { data, error, reload } = useLoad(getTree)
  const locked = data?.revealed === false

  // While locked, look again now and then and whenever the phone comes back to this page, so the tree opens by itself.
  useEffect(() => {
    if (!locked) return
    const timer = setInterval(reload, POLL_MS)
    const visible = () => document.visibilityState === 'visible' && void reload()
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [locked, reload])

  return (
    <>
      <h1>내 크리스마스 트리</h1>
      <Status error={error} loading={!data} retry={reload} />
      {data && !data.revealed && (
        <>
          {/* Nothing here may hint at how many papers arrived: no count, and no placeholder per card. */}
          <Countdown onReveal={reload} />
          <ChristmasTree items={[]} render={() => null} />
        </>
      )}
      {data?.revealed && <OpenTree memberId={memberId} cards={data.cards} />}
    </>
  )
}

/**
 * Time left until the reveal, ticking every second. Counted against the server's clock, so a phone set wrong still
 * opens at the right moment; at zero it asks for the tree, and the server decides whether it really is open.
 */
function Countdown({ onReveal }: { onReveal: () => void }) {
  const { data } = useLoad(getReveal)
  const [, tick] = useState(0)
  const fired = useRef(false)

  // How far the phone's clock is behind the server's, measured when the reveal time arrived.
  const offset = useMemo(() => (data ? Date.parse(data.now) - Date.now() : 0), [data])
  const revealAt = data ? Date.parse(data.revealAt) : null
  const remaining = revealAt === null ? null : revealAt - (Date.now() + offset)

  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (remaining !== null && remaining <= 0 && !fired.current) {
      fired.current = true
      onReveal()
    }
  }, [remaining, onReveal])

  return (
    <div className="countdown" role="status">
      {revealAt === null ? (
        <p className="waiting">공개 시각이 되면 트리가 열려요.</p>
      ) : (
        <>
          <p className="waiting">{formatRevealAt(new Date(revealAt))}에 트리가 열려요</p>
          <p className="countdown-time" aria-label="공개까지 남은 시간">
            {remaining! > 0 ? formatRemaining(remaining!) : '곧 열려요!'}
          </p>
        </>
      )}
    </div>
  )
}

function OpenTree({ memberId, cards }: { memberId: number; cards: ReceivedCard[] }) {
  const openedKey = `rp:opened:${memberId}`
  const [opened, setOpened] = useState(() => new Set(load<string[]>(openedKey) ?? []))
  const [current, setCurrent] = useState<number | null>(null)

  const open = (card: ReceivedCard, index: number) => {
    const next = new Set(opened).add(card.id)
    setOpened(next)
    save(openedKey, [...next])
    setCurrent(index)
  }

  return (
    <>
      <p className="count" role="status">
        {cards.length === 0 ? (
          '받은 롤링페이퍼가 없어요'
        ) : (
          <>
            트리에 카드 <strong>{cards.length}</strong>장이 걸렸어요
          </>
        )}
      </p>
      {cards.length > 0 && <p className="muted center">카드를 눌러 하나씩 열어 보세요.</p>}
      <ChristmasTree
        items={cards.map((card, index) => ({ card, index }))}
        render={({ card, index }) => (
          <button
            key={card.id}
            type="button"
            className={`hung paper ${card.stationery}${opened.has(card.id) ? ' opened' : ''}`}
            aria-label={`${index + 1}번째 카드 ${opened.has(card.id) ? '다시 보기' : '열기'}`}
            onClick={() => open(card, index)}
          >
            <span aria-hidden="true">
              {opened.has(card.id) ? STATIONERY.find((s) => s.id === card.stationery)?.icon : '✉️'}
            </span>
          </button>
        )}
      />
      {current !== null && cards[current] && <CardDialog card={cards[current]} onClose={() => setCurrent(null)} />}
    </>
  )
}

function CardDialog({ card, onClose }: { card: ReceivedCard; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [])

  return (
    <dialog ref={ref} className="card-dialog" aria-label="받은 카드" onClose={onClose}>
      <article className={`paper ${card.stationery}`}>
        {/* tabIndex keeps the focus (and so the view) at the start of the letter instead of on the button below. */}
        <div className="card-scroll" tabIndex={0}>
          <p className="paper-body">{card.content}</p>
          <p className="sender">From. {card.senderName ?? '익명'}</p>
        </div>
        <button type="button" className="button primary" onClick={() => ref.current?.close()}>
          닫기
        </button>
      </article>
    </dialog>
  )
}
