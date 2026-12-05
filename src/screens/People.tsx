import { getRecipients } from '../api'
import { Badges, Status, useLoad } from '../components'
import { PART_LABEL, type Member } from '../types'

export default function People() {
  const { data, error, reload } = useLoad(getRecipients)
  const groups = groupRecipients(data ?? [])

  return (
    <>
      <h1>누구에게 쓸까요?</h1>
      <a className="all-card" href="#/write/all">
        <span className="all-card-title">🎄 공용 트리에 걸기</span>
        <span className="all-card-sub">모두가 함께 읽는 공용 트리에 편지를 걸어요</span>
      </a>
      <Status error={error} loading={!data} retry={reload} />
      {groups.map((group) => (
        <section key={group.title}>
          <h2>{group.title}</h2>
          <ul className="name-cards">
            {group.members.map((member) => (
              <li key={member.id}>
                <NameCard member={member} />
              </li>
            ))}
          </ul>
        </section>
      ))}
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

function NameCard({ member }: { member: Member }) {
  return (
    <a className="name-card" href={`#/write/${member.id}`}>
      <strong>{member.name}</strong>
      <span className="muted-dark">{PART_LABEL[member.part]}</span>
      <Badges member={member} />
    </a>
  )
}
