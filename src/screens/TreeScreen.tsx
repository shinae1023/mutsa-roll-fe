import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { getReveal, getTree, setCardShared, shareErrorMessage } from '../api'
import { ChristmasTree } from '../ChristmasTree'
import { Status, useLoad } from '../components'
import { formatRevealAt, splitRemaining } from '../countdown'
import { fromLabel } from '../letters'
import { loadRead, markRead, nextUnread, saveRead, unreadCount, type TreeKind } from '../readState'
import { cardDelays, rememberRevealShow, seenRevealShow, shouldPlayRevealShow, SHOW_MS } from '../revealShow'
import { SaveImageButton } from '../SaveImage'
import { Snowfall } from '../Snowfall'
import { STATIONERY, type ReceivedCard, type Stationery } from '../types'

const POLL_MS = 20_000
/** The president can move the reveal time; a countdown already on screen picks the change up within this. */
const REVEAL_POLL_MS = 60_000
/** At zero the server may still say locked for a moment (a phone a little ahead, a slow network): ask this often… */
const EDGE_POLL_MS = 1_500
/** …for this long after zero, before falling back to the usual {@link POLL_MS}. */
const EDGE_POLL_FOR_MS = 30_000
/** How long "트리가 열렸어요!" stays, a little longer than the cards take to land. */
const REVEAL_MESSAGE_MS = SHOW_MS + 1_000

export default function TreeScreen({ memberId, memberName }: { memberId: number; memberName: string }) {
  const { data, error, reload } = useLoad(getTree)
  usePollWhileLocked(data?.revealed === false, reload)
  const playing = useRevealShow(data?.revealed, memberId, 'personal')
  // Sharing changes a card while this screen holds the tree it loaded; what the server confirmed counts from then on.
  const [sharedNow, setSharedNow] = useState<Record<string, boolean>>({})
  const cards = data?.revealed ? data.cards.map((card) => ({ ...card, shared: sharedNow[card.id] ?? card.shared })) : []
  const to = `To. ${memberName}`
  const asImage = (card: ReceivedCard) => ({
    to,
    content: card.content,
    from: fromLabel(card.senderName),
    stationery: card.stationery,
  })

  return (
    <>
      <h1>내 크리스마스 트리</h1>
      <Status error={error} loading={!data} retry={reload} />
      {data && !data.revealed && <LockedTree onReveal={reload} />}
      {data?.revealed && (
        <OpenTree
          kind="personal"
          memberId={memberId}
          playing={playing}
          cards={cards}
          keyOf={(card) => card.id}
          summary={
            cards.length === 0 ? (
              '받은 롤링페이퍼가 없어요'
            ) : (
              <>
                트리에 카드 <strong>{cards.length}</strong>장이 걸렸어요
              </>
            )
          }
          dialog={(card, close, index) => (
            <CardDialog stationery={card.stationery} content={card.content} from={fromLabel(card.senderName)} onClose={close}>
              <ShareBox card={card} onChange={(shared) => setSharedNow((now) => ({ ...now, [card.id]: shared }))} />
              <SaveImageButton
                label="🖼️ 이미지로 저장"
                name={memberName}
                suffix={`card${index + 1}`}
                letters={() => [asImage(card)]}
              />
            </CardDialog>
          )}
          below={
            cards.length > 0 && (
              <div className="save-all">
                <SaveImageButton
                  label="🖼️ 받은 편지 모두 이미지로 저장"
                  name={memberName}
                  suffix={null}
                  title={`${to} · 받은 롤링페이퍼 ${cards.length}장`}
                  letters={() => cards.map(asImage)}
                />
                <p className="muted small center">휴대폰에서는 공유 창의 ‘이미지 저장’으로 사진 앱에 담을 수 있어요.</p>
              </div>
            )
          }
        />
      )}
    </>
  )
}

/**
 * Whether the opening show plays now: when this screen saw the tree locked and then open, or the first time this
 * member sees it open on this phone (see {@link shouldPlayRevealShow}). Decided before the open tree is first painted,
 * so the cards never flash in place before dropping.
 */
export function useRevealShow(revealed: boolean | undefined, memberId: number, kind: TreeKind): boolean {
  const sawLocked = useRef(false)
  const [playing, setPlaying] = useState(false)

  useLayoutEffect(() => {
    if (revealed === false) {
      sawLocked.current = true
      setPlaying(false)
      return
    }
    if (revealed !== true) return
    const play = shouldPlayRevealShow({ sawLocked: sawLocked.current, seenBefore: seenRevealShow(memberId, kind) })
    sawLocked.current = false
    rememberRevealShow(memberId, kind)
    if (play) setPlaying(true)
  }, [revealed, memberId, kind])

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => setPlaying(false), REVEAL_MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [playing])

  return playing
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

/**
 * The waiting screen: snow, a big countdown and the tree with its lights off. Nothing here may hint at how many cards
 * wait: no count, no placeholder per card.
 */
export function LockedTree({ onReveal }: { onReveal: () => void }) {
  return (
    <div className="locked">
      <Snowfall />
      <Countdown onReveal={onReveal} />
      <ChristmasTree items={[]} render={() => null} lights="off" />
      <p className="muted center small locked-note">🎁 그때 트리에 불이 켜지고 편지가 하나씩 걸려요</p>
    </div>
  )
}

const two = (n: number) => String(n).padStart(2, '0')

/**
 * Time left until the reveal, ticking each second. Counted against the server's clock, so a phone set wrong still
 * opens at the right moment; at zero it asks for the tree, and the server decides whether it really is open: if it
 * still says locked, it asks again every {@link EDGE_POLL_MS} for a while. The reveal time itself is asked again now
 * and then, since the president can move it.
 */
function Countdown({ onReveal }: { onReveal: () => void }) {
  const { data, reload } = useLoad(getReveal)
  usePolling(true, reload, REVEAL_POLL_MS)
  const [, tick] = useState(0)

  // How far the phone's clock is behind the server's, as measured when the answer arrived.
  const offset = data ? Date.parse(data.now) - data.receivedAt : 0
  const revealAt = data ? Date.parse(data.revealAt) : null
  const remaining = revealAt === null ? null : revealAt - (Date.now() + offset)
  const due = remaining !== null && remaining <= 0

  // Wakes up right when the shown second changes (and so right at zero), rather than on a fixed beat.
  useEffect(() => {
    const delay = remaining !== null && remaining > 0 ? ((remaining - 1) % 1000) + 1 : 1000
    const timer = setTimeout(() => tick((n) => n + 1), delay + 5)
    return () => clearTimeout(timer)
  })

  // At zero: ask for the tree now, then often for a while. A reveal time moved later meanwhile counts down anew.
  useEffect(() => {
    if (!due) return
    onReveal()
    void reload()
    const started = Date.now()
    const timer = setInterval(() => {
      if (Date.now() - started > EDGE_POLL_FOR_MS) clearInterval(timer)
      else onReveal()
    }, EDGE_POLL_MS)
    return () => clearInterval(timer)
  }, [due, revealAt, onReveal, reload])

  if (revealAt === null) {
    return (
      <div className="countdown">
        <p className="waiting" role="status">
          공개 시각이 되면 트리가 열려요.
        </p>
      </div>
    )
  }
  const { days, hours, minutes, seconds } = splitRemaining(remaining!)
  return (
    <div className="countdown">
      <p className="waiting" role="status">
        {formatRevealAt(new Date(revealAt))}에 트리가 열려요
      </p>
      {due ? (
        <p className="countdown-soon" role="timer" aria-label="공개까지 남은 시간">
          곧 열려요! ✨
        </p>
      ) : (
        <p className="countdown-units" role="timer" aria-label="공개까지 남은 시간">
          {[
            [String(days), '일'],
            [two(hours), '시간'],
            [two(minutes), '분'],
            [two(seconds), '초'],
          ].map(([value, unit]) => (
            <span key={unit} className="countdown-unit">
              <span className="countdown-value">{value}</span>
              <span className="countdown-label">{unit}</span>
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

/**
 * The open tree: every card hangs on it, and a tap opens it in a dialog. Cards not opened yet wear a NEW ribbon and
 * are counted above the tree; what has been opened is remembered on the phone, per member and tree. While the show
 * plays, the lights come on and the cards drop onto the branches one by one.
 */
export function OpenTree<Card extends { stationery: Stationery }>({
  kind,
  memberId,
  playing,
  cards,
  keyOf,
  summary,
  dialog,
  below,
}: {
  kind: TreeKind
  memberId: number
  playing: boolean
  cards: Card[]
  keyOf: (card: Card) => string
  summary: ReactNode
  dialog: (card: Card, close: () => void, index: number) => ReactNode
  /** Under the tree, for the actions on all cards at once. */
  below?: ReactNode
}) {
  const [read, setRead] = useState(() => loadRead(memberId, kind))
  const [current, setCurrent] = useState<number | null>(null)
  const ids = cards.map(keyOf)
  const unread = unreadCount(ids, read)
  const delays = playing ? cardDelays(cards.length) : []

  const open = (index: number) => {
    const next = markRead(read, ids[index])
    if (next !== read) {
      setRead(next)
      saveRead(memberId, kind, next)
    }
    setCurrent(index)
  }
  const openNextUnread = () => {
    const index = nextUnread(ids, read)
    if (index !== null) open(index)
  }

  return (
    <>
      {playing && (
        <p className="reveal-message" role="status">
          🎄 트리가 열렸어요!
        </p>
      )}
      <p className="count" role="status">
        {summary}
      </p>
      {cards.length > 0 && (
        <div className="unread-bar">
          <p className="unread-count" data-testid="unread-count">
            {unread > 0 ? (
              <>
                안 읽은 카드 <strong>{unread}</strong>장
              </>
            ) : (
              '모든 카드를 읽었어요 ✨'
            )}
          </p>
          {unread > 0 && (
            <button type="button" className="button unread-next" onClick={openNextUnread}>
              ✉️ 안 읽은 카드부터 열기
            </button>
          )}
        </div>
      )}
      {cards.length > 0 && <p className="muted center">카드를 눌러 하나씩 열어 보세요.</p>}
      <ChristmasTree
        lights={playing ? 'turning-on' : 'on'}
        items={cards.map((card, index) => ({ card, index, seen: read.has(ids[index]) }))}
        render={({ card, index, seen }) => (
          <button
            key={ids[index]}
            type="button"
            className={`hung paper ${card.stationery}${seen ? ' opened' : ' unread'}`}
            style={playing ? ({ '--drop-delay': `${delays[index]}ms` } as CSSProperties) : undefined}
            aria-label={`${index + 1}번째 카드 ${seen ? '다시 보기' : '열기'}`}
            onClick={() => open(index)}
          >
            <span className="hung-icon" aria-hidden="true">
              {seen ? STATIONERY.find((s) => s.id === card.stationery)?.icon : '✉️'}
            </span>
            {!seen && (
              <span className="new-ribbon" aria-hidden="true">
                NEW
              </span>
            )}
          </button>
        )}
      />
      {below}
      {current !== null && cards[current] && dialog(cards[current], () => setCurrent(null), current)}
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
