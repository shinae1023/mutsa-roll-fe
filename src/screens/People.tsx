import { useState } from 'react'
import { getMyPapers, getRecipients } from '../api'
import { Badges, Status, useLoad } from '../components'
import { PART_LABEL, type Member } from '../types'
import { papersByRecipient, progressOf, progressText, writtenMark } from '../writtenTo'
import './People.css'

export default function People() {
  const { data, error, reload } = useLoad(getRecipients)
  // My own papers, only to mark whom I wrote to. Until they are in (or if they fail), the cards show no marks.
  const mine = useLoad(getMyPapers).data
  const [onlyUnwritten, setOnlyUnwritten] = useState(false)
  const groups = groupRecipients(data ?? [])
  const written = mine ? papersByRecipient(mine) : null
  const overall = written && groups.length > 0 ? progressOf(groups.flatMap((g) => g.members), written) : null
  // The filter only makes sense while some are written and some are not; otherwise every card is shown.
  const canFilter = overall !== null && overall.written > 0 && overall.written < overall.total

  return (
    <>
      <h1>누구에게 쓸까요?</h1>
      <a className="all-card" href="#/write/all">
        <span className="all-card-title">🎄 공용 트리에 걸기</span>
        <span className="all-card-sub">모두가 함께 읽는 공용 트리에 편지를 걸어요</span>
      </a>
      <Status error={error} loading={!data} retry={reload} />
      {overall && (
        <div className="write-progress">
          <p className="write-progress-text">
            {progressText(overall)} <span aria-hidden="true">🎄</span>
          </p>
          {canFilter && (
            <button
              type="button"
              className="filter-chip"
              aria-pressed={onlyUnwritten}
              onClick={() => setOnlyUnwritten((on) => !on)}
            >
              {onlyUnwritten ? '✓ ' : ''}아직 안 쓴 사람만 보기
            </button>
          )}
        </div>
      )}
      {groups.map((group) => {
        const shown =
          canFilter && onlyUnwritten && written ? group.members.filter((m) => !written.has(m.id)) : group.members
        return (
          <section key={group.title}>
            <div className="group-head">
              <h2>{group.title}</h2>
              {overall && overall.written > 0 && written && <span className="group-progress">{progressText(progressOf(group.members, written))}</span>}
            </div>
            {shown.length > 0 ? (
              <ul className="name-cards">
                {shown.map((member) => (
                  <li key={member.id}>
                    <NameCard member={member} papers={written?.get(member.id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small all-written">모두에게 썼어요 🎉</p>
            )}
          </section>
        )
      })}
    </>
  )
}

/** Accounts that are on the roster but never shown as someone to write to (e.g. a test account). */
export const HIDDEN_NAMES = ['테스트']

/**
 * Two groups: 운영진 (the president first, then the part staff) and 아기사자 (everyone else). Within a group, members
 * keep the server's order, by part and then name. Each member is listed once; empty groups are left out.
 */
export function groupRecipients(all: Member[]): { title: string; members: Member[] }[] {
  const members = all.filter((m) => !HIDDEN_NAMES.includes(m.name.trim()))
  const staff = members.filter((m) => m.staff || m.president)
  return [
    { title: '운영진', members: [...staff.filter((m) => m.president), ...staff.filter((m) => !m.president)] },
    { title: '아기사자', members: members.filter((m) => !m.staff && !m.president) },
  ].filter((group) => group.members.length > 0)
}

function NameCard({ member, papers }: { member: Member; papers?: number }) {
  const mark = writtenMark(papers)
  return (
    <a className={mark ? 'name-card written' : 'name-card'} href={`#/write/${member.id}`}>
      {mark && (
<span className="written-mark">{mark}</span>
      )}
      <strong>{member.name}</strong>
      <span className="muted-dark">{PART_LABEL[member.part]}</span>
      <Badges member={member} />
    </a>
  )
}
