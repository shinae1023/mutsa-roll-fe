import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getReveal, getTree, setCardShared, shareErrorMessage } from '../api'
import { ChristmasTree } from '../ChristmasTree'
import { Status, useLoad } from '../components'
import { formatRemaining, formatRevealAt } from '../countdown'
import { fromLabel } from '../letters'
import { load, save } from '../storage'
import { STATIONERY, type ReceivedCard, type Stationery } from '../types'

const POLL_MS = 20_000
/** The president can move the reveal time; a countdown already on screen picks the change up within this. */
const REVEAL_POLL_MS = 60_000

export default function TreeScreen({ memberId }: { memberId: number }) {
  const { data, error, reload } = useLoad(getTree)
  usePollWhileLocked(data?.revealed === false, reload)
  // Sharing changes a card while this screen holds the tree it loaded; what the server confirmed counts from then on.
  const [sharedNow, setSharedNow] = useState<Record<string, boolean>>({})

  return (
    <>
      <h1>내 크리스마스 트리</h1>
      <Status error={error} loading={!data} retry={reload} />
      {data && !data.revealed && <LockedTree onReveal={reload} />}
      {data?.revealed && (
        <OpenTree
          openedKey={`rp:opened:${memberId}`}
          cards={data.cards.map((card) => ({ ...card, shared: sharedNow[card.id] ?? card.shared }))}
          keyOf={(card) => card.id}
          summary={
            data.cards.length === 0 ? (
              '받은 롤링페이퍼가 없어요'
            ) : (
              <>
                트리에 카드 <strong>{data.cards.length}</strong>장이 걸렸어요
              </>
            )
          }
          dialog={(card, close) => (
            <CardDialog stationery={card.stationery} content={card.content} from={fromLabel(card.senderName)} onClose={close}>
              <ShareBox card={card} onChange={(shared) => setSharedNow((now) => ({ ...now, [card.id]: shared }))} />
            </CardDialog>
          )}
        />
      )}
    </>
  )
}

/** While locked, look again now and then and whenever the phone comes back to this page, so the tree opens by itself. */
export function usePollWhileLocked(locked: boolean, reload: () => void) {
  usePolling(locked, reload, POLL_MS)
}

/** While active, calls reload every intervalMs and whenever the phone comes back to this page. */
export function usePolling(active: boolean, reload: () => void, intervalMs: number) {
  useEffect(() => {
    if (!active) return
    const timer = setInterval(reload, intervalMs)
    const visible = () => document.visibilityState === 'visible' && void reload()
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [active, reload, intervalMs])
}

/** The countdown over a bare tree. Nothing here may hint at how many cards wait: no count, no placeholder per card. */
export function LockedTree({ onReveal }: { onReveal: () => void }) {
  return (
    <>
      <Countdown onReveal={onReveal} />
      <ChristmasTree items={[]} render={() => null} />
    </>
  )
}

/**
 * Time left until the reveal, ticking every second. Counted against the server's clock, so a phone set wrong still
 * opens at the right moment; at zero it asks for the tree, and the server decides whether it really is open. The
 * reveal time itself is asked again now and then, since the president can move it.
 */
function Countdown({ onReveal }: { onReveal: () => void }) {
  const { data, reload } = useLoad(getReveal)
  usePolling(true, reload, REVEAL_POLL_MS)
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

  // A moved reveal time counts down anew, and asks for the tree again when it is reached.
  useEffect(() => {
    fired.current = false
  }, [revealAt])

  useEffect(() => {
    if (remaining !== null && remaining <= 0 && !fired.current) {
      fired.current = true
      onReveal()
      // In case the time was moved later meanwhile: then the countdown goes on.
      void reload()
    }
  }, [remaining, onReveal, reload])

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

/** The open tree: every card hangs on it, and a tap opens it in a dialog. Opened cards are remembered on the phone. */
export function OpenTree<Card extends { stationery: Stationery }>({
  cards,
  openedKey,
  keyOf,
  summary,
  dialog,
}: {
  cards: Card[]
  openedKey: string
  keyOf: (card: Card) => string
  summary: ReactNode
  dialog: (card: Card, close: () => void) => ReactNode
}) {
  const [opened, setOpened] = useState(() => new Set(load<string[]>(openedKey) ?? []))
  const [current, setCurrent] = useState<number | null>(null)

  const open = (card: Card, index: number) => {
    const next = new Set(opened).add(keyOf(card))
    setOpened(next)
    save(openedKey, [...next])
    setCurrent(index)
  }

  return (
    <>
      <p className="count" role="status">
        {summary}
      </p>
      {cards.length > 0 && <p className="muted center">카드를 눌러 하나씩 열어 보세요.</p>}
      <ChristmasTree
        items={cards.map((card, index) => ({ card, index, seen: opened.has(keyOf(card)) }))}
        render={({ card, index, seen }) => (
          <button
            key={keyOf(card)}
            type="button"
            className={`hung paper ${card.stationery}${seen ? ' opened' : ''}`}
            aria-label={`${index + 1}번째 카드 ${seen ? '다시 보기' : '열기'}`}
            onClick={() => open(card, index)}
          >
            <span aria-hidden="true">{seen ? STATIONERY.find((s) => s.id === card.stationery)?.icon : '✉️'}</span>
          </button>
        )}
      />
      {current !== null && cards[current] && dialog(cards[current], () => setCurrent(null))}
    </>
  )
}

/** One card, opened: the letter on its stationery, whom it was for (if given) and who wrote it. */
export function CardDialog({
  stationery,
  content,
  from,
  to,
  label,
  ariaLabel = '받은 카드',
  onClose,
  children,
}: {
  stationery: Stationery
  content: string
  from: string
  to?: string
  label?: string
  ariaLabel?: string
  onClose: () => void
  /** Actions below the letter, above 닫기. */
  children?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [])

  return (
    <dialog ref={ref} className="card-dialog" aria-label={ariaLabel} onClose={onClose}>
      <article className={`paper ${stationery}`}>
        {/* tabIndex keeps the focus (and so the view) at the start of the letter instead of on the button below. */}
        <div className="card-scroll" tabIndex={0}>
          {(to || label) && (
            <p className="recipient">
              {to && <span>{to}</span>}
              {label && <span className="tag shared-label">{label}</span>}
            </p>
          )}
          <p className="paper-body">{content}</p>
          <p className="sender">{from}</p>
        </div>
        {children}
        <button type="button" className="button primary" onClick={() => ref.current?.close()}>
          닫기
        </button>
      </article>
    </dialog>
  )
}

/** Hangs a received card on the public tree too, or takes it off; the button shows what the server confirmed. */
function ShareBox({ card, onChange }: { card: ReceivedCard; onChange: (shared: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)

  const toggle = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      await setCardShared(card.id, !card.shared)
      onChange(!card.shared)
    } catch (failure) {
      setError(shareErrorMessage(failure))
    }
    inFlight.current = false
    setBusy(false)
  }

  return (
    <div className="share-box">
      <p className="share-note">
        {card.shared && <strong>🌲 공용 트리에 걸려 있어요. </strong>}
        공유하면 모든 사람이 공용 트리에서 볼 수 있어요. 보낸 사람 표시는 그대로예요(익명은 익명).
      </p>
      {error && (
        <p className="share-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="button wide" onClick={toggle} disabled={busy}>
        {busy ? '잠시만요…' : card.shared ? '공유 취소' : '공용 트리에 공유하기'}
      </button>
    </div>
  )
}
