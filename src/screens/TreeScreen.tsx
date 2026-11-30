import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getTree } from '../api'
import { Status, useLoad } from '../components'
import { load, save } from '../storage'
import { MIN_ROWS, treeRows } from '../tree'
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
          <p className="count" role="status">
            받은 롤링페이퍼 <strong>{data.count}</strong>장
          </p>
          <p className="muted center">공개 시각이 되면 트리의 카드를 열어 볼 수 있어요.</p>
          <button type="button" className="button ghost wide" onClick={reload}>
            새로고침
          </button>
          <ChristmasTree
            items={Array.from({ length: data.count }, (_, i) => i)}
            render={(i) => (
              <span key={i} className="hung closed" role="img" aria-label="잠긴 카드">
                🔒
              </span>
            )}
          />
        </>
      )}
      {data?.revealed && <OpenTree memberId={memberId} cards={data.cards} />}
    </>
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

function ChristmasTree<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  const rows = treeRows(items)
  return (
    <div className="tree" data-testid="christmas-tree">
      <div className="tree-star" aria-hidden="true">
        ⭐
      </div>
      {rows.map((row, index) => (
        <div
          key={index}
          className="tier"
          // Branches widen downwards and then stay as wide as the screen.
          style={{ width: `${Math.min(100, 52 + (index * 48) / (MIN_ROWS - 1))}%` }}
        >
          {row.length > 0 ? (
            row.map(render)
          ) : (
            <span className="baubles" aria-hidden="true">
              {index % 2 === 0 ? '🔴 🟡' : '🟡 🔵 🔴'}
            </span>
          )}
        </div>
      ))}
      <div className="trunk" aria-hidden="true" />
    </div>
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
