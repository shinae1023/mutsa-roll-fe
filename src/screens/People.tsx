import { getRecipients } from '../api'
import { Badges, Status, useLoad } from '../components'
import { PART_LABEL, PARTS, type Member } from '../types'

export default function People() {
  const { data, error, reload } = useLoad(getRecipients)
  const groups = [
    { title: '대표', members: data?.filter((m) => m.part === null) ?? [] },
    ...PARTS.map((part) => ({ title: PART_LABEL[part], members: data?.filter((m) => m.part === part) ?? [] })),
  ].filter((group) => group.members.length > 0)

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

function NameCard({ member }: { member: Member }) {
  return (
    <a className="name-card" href={`#/write/${member.id}`}>
      <strong>{member.name}</strong>
      {member.part && <span className="muted-dark">{PART_LABEL[member.part]}</span>}
      <Badges member={member} />
    </a>
  )
}
