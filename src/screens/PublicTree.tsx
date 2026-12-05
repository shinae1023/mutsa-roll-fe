import { getPublicTree } from '../api'
import { Status, useLoad } from '../components'
import { publicCardLabels } from '../letters'
import { CardDialog, LockedTree, OpenTree, usePollWhileLocked, useRevealShow } from './TreeScreen'

/** The tree everyone shares: letters to everyone, and papers their recipients chose to share. */
export default function PublicTree({ memberId }: { memberId: number }) {
  const { data, error, reload } = useLoad(getPublicTree)
  usePollWhileLocked(data?.revealed === false, reload)
  const playing = useRevealShow(data?.revealed, memberId, 'public')

  return (
    <>
      <h1>공용 트리</h1>
      <p className="muted center intro">직접 건 편지와 함께 나누고 싶은 편지가 걸리는 트리예요.</p>
      <Status error={error} loading={!data} retry={reload} />
      {data && !data.revealed && <LockedTree onReveal={reload} />}
      {data?.revealed && (
        <OpenTree
          kind="public"
          memberId={memberId}
          playing={playing}
          cards={data.cards}
          // A letter and a shared paper are kept apart on the server and could share an id.
          keyOf={(card) => `${card.kind}:${card.id}`}
          summary={
            data.cards.length === 0 ? (
              '아직 공용 트리에 걸린 편지가 없어요'
            ) : (
              <>
                공용 트리에 카드 <strong>{data.cards.length}</strong>장이 걸렸어요
              </>
            )
          }
          dialog={(card, close) => {
            const { to, from, shared } = publicCardLabels(card)
            return (
              <CardDialog
                stationery={card.stationery}
                content={card.content}
                to={to}
                from={from}
                label={shared ? '공유된 편지' : undefined}
                ariaLabel="공용 트리 카드"
                onClose={close}
              />
            )
          }}
        />
      )}
    </>
  )
}
