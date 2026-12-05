import { useEffect, useState } from 'react'
import { getMyPapers, getMyPublicLetters } from '../api'
import { Badges, Status, useLoad } from '../components'
import { sentNotice } from '../draft'
import { mergeMyLetters, TO_ALL } from '../letters'
import { PART_LABEL, STATIONERY } from '../types'

const dateFormat = new Intl.DateTimeFormat('ko', { dateStyle: 'medium', timeStyle: 'short' })

/** Every letter I wrote, to a member or to everyone, newest first. */
export default function Mine() {
  const papers = useLoad(getMyPapers)
  const letters = useLoad(getMyPublicLetters)
  const data = papers.data && letters.data ? mergeMyLetters(papers.data, letters.data) : null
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
        {data?.map((letter) => (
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
                  <strong>To. {TO_ALL}</strong>
                  <span>🌲 공용 트리</span>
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
    </>
  )
}
