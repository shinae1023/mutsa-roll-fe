import { useEffect, useState } from 'react'
import { getMyPapers } from '../api'
import { Badges, Status, useLoad } from '../components'
import { sentNotice } from '../draft'
import { PART_LABEL, STATIONERY } from '../types'

const dateFormat = new Intl.DateTimeFormat('ko', { dateStyle: 'medium', timeStyle: 'short' })

export default function Mine() {
  const { data, error, reload } = useLoad(getMyPapers)
  const [justSent] = useState(() => sentNotice.pending)
  useEffect(() => {
    sentNotice.pending = false
  }, [])

  return (
    <>
      <h1>내가 쓴 롤링페이퍼</h1>
      {justSent && (
        <p className="notice success" role="status">
          🎁 롤링페이퍼를 보냈어요!
        </p>
      )}
      <Status error={error} loading={!data} retry={reload} />
      {data?.length === 0 && <p className="muted center">아직 쓴 롤링페이퍼가 없어요.</p>}
      <ul className="my-papers">
        {data?.map((paper) => (
          <li key={paper.id} className={`paper ${paper.stationery}`}>
            <div className="paper-head">
              <strong>To. {paper.recipient.name}</strong>
              {paper.recipient.part && <span>{PART_LABEL[paper.recipient.part]}</span>}
              <Badges member={paper.recipient} />
            </div>
            <p className="paper-body">{paper.content}</p>
            <div className="paper-foot">
              <span className="tag">{paper.anonymous ? '익명' : '실명'}</span>
              <span>{STATIONERY.find((s) => s.id === paper.stationery)?.label}</span>
              <time dateTime={paper.createdAt}>{dateFormat.format(new Date(paper.createdAt))}</time>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
