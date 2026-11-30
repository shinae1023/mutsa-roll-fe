import { getRecipients } from '../api'
import { Badges, Status, useLoad } from '../components'
import { PART_LABEL, PARTS, type Member } from '../types'

export default function People() {
  const { data, error, reload } = useLoad(getRecipients)
  const groups = groupRecipients(data ?? [])

  return (
    <>
      <h1>누구에게 쓸까요?</h1>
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

/**
 * The president first, then each part. The president has a part too, but is identified by the flag alone and listed
 * only once, in a group of their own. Empty groups are left out.
 */
export function groupRecipients(members: Member[]): { title: string; members: Member[] }[] {
  return [
    { title: '대표', members: members.filter((m) => m.president) },
    ...PARTS.map((part) => ({
      title: PART_LABEL[part],
      members: members.filter((m) => !m.president && m.part === part),
    })),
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
