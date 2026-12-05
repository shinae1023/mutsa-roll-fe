import { useEffect, useState } from 'react'
import { getMyPapers, getMyPublicLetters } from '../api'
import { Badges, Status, useLoad } from '../components'
import { sentNotice } from '../draft'
import { mergeMyLetters, ON_PUBLIC_TREE } from '../letters'
import { PART_LABEL, STATIONERY } from '../types'

/** Letters shown at first, and how many more each tap of "더 보기" adds; a long list then renders quickly. */
export const PAGE_SIZE = 20

const dateFormat = new Intl.DateTimeFormat('ko', { dateStyle: 'medium', timeStyle: 'short' })

/** Every letter I wrote, to a member or to everyone, newest first. */
export default function Mine() {
  const papers = useLoad(getMyPapers)
  const letters = useLoad(getMyPublicLetters)
  const data = papers.data && letters.data ? mergeMyLetters(papers.data, letters.data) : null
  const [shown, setShown] = useState(PAGE_SIZE)
  const [justSent] = useState(() => sentNotice.pending)
  useEffect(() => {
    sentNotice.pending = false
  }, [])

  return (
    <>
      <h1>내가 쓴 편지</h1>
      {justSent && (
        <p className="notice success" role="status">
          🎁 편지를 보냈어요!
        </p>
      )}
      <Status
        error={papers.error ?? letters.error}
        loading={!data}
        retry={() => {
          if (papers.error) void papers.reload()
          if (letters.error) void letters.reload()
        }}
      />
      {data?.length === 0 && <p className="muted center">아직 쓴 편지가 없어요.</p>}
      <ul className="my-papers">
        {data?.slice(0, shown).map((letter) => (
          <li key={`${letter.kind}:${letter.id}`} className={`paper ${letter.stationery}`}>
            <div className="paper-head">
              {letter.kind === 'paper' ? (
                <>
                  <strong>To. {letter.recipient.name}</strong>
                  <span>{PART_LABEL[letter.recipient.part]}</span>
                  <Badges member={letter.recipient} />
                </>
              ) : (
                <>
                  <strong>{ON_PUBLIC_TREE}</strong>
                </>
              )}
            </div>
            <p className="paper-body">{letter.content}</p>
            <div className="paper-foot">
              <span className="tag">{letter.anonymous ? '익명' : '실명'}</span>
              <span>{STATIONERY.find((s) => s.id === letter.stationery)?.label}</span>
              <time dateTime={letter.createdAt}>{dateFormat.format(new Date(letter.createdAt))}</time>
            </div>
          </li>
        ))}
      </ul>
      {data && data.length > shown && (
        <button type="button" className="button more" onClick={() => setShown((n) => n + PAGE_SIZE)}>
          더 보기 ({shown}/{data.length})
        </button>
      )}
    </>
  )
}
