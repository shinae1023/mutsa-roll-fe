import { describe, expect, it } from 'vitest'
import { groupRecipients } from './screens/People'
import type { Member, MyPaper } from './types'
import { papersByRecipient, progressOf, progressText, writtenMark } from './writtenTo'

const member = (id: number, staff = false, name = `m${id}`): Member => ({
  id,
  name,
  part: 'FRONTEND',
  staff,
  president: false,
})
const paperTo = (recipient: Member, n = 0): MyPaper => ({
  id: `p${recipient.id}-${n}`,
  recipient,
  content: '메리 크리스마스',
  stationery: 'HOLLY',
  anonymous: false,
  createdAt: '2026-12-05T10:00:00Z',
})

describe('whom I wrote to', () => {
  it('counts papers per recipient, leaving out the ones I never wrote to', () => {
    const [a, b, c] = [member(1), member(2), member(3)]
    const written = papersByRecipient([paperTo(a), paperTo(b, 1), paperTo(b, 2)])
    expect(written.get(1)).toBe(1)
    expect(written.get(2)).toBe(2)
    expect(written.has(c.id)).toBe(false)
    expect(papersByRecipient([]).size).toBe(0)
  })

  it('counts progress per group by people, not by papers', () => {
    const staff = [member(1, true), member(2, true)]
    const babies = [member(3), member(4), member(5)]
    const groups = groupRecipients([...staff, ...babies])
    const written = papersByRecipient([paperTo(staff[0]), paperTo(staff[0], 1), paperTo(babies[2])])

    expect(groups.map((g) => [g.title, progressOf(g.members, written)])).toEqual([
      ['운영진', { total: 2, written: 1 }],
      ['아기사자', { total: 3, written: 1 }],
    ])
    expect(progressOf(groups.flatMap((g) => g.members), written)).toEqual({ total: 5, written: 2 })
  })

  it('ignores papers to people not listed (hidden accounts, people who left)', () => {
    const hidden = member(9, false, '테스트')
    const listed = groupRecipients([member(1), hidden]).flatMap((g) => g.members)
    const written = papersByRecipient([paperTo(hidden), paperTo(member(42))])
    expect(progressOf(listed, written)).toEqual({ total: 1, written: 0 })
  })

  it('says it in Korean', () => {
    expect(progressText({ total: 33, written: 8 })).toBe('33명 중 8명에게 썼어요')
    expect(progressText({ total: 4, written: 0 })).toBe('4명 중 0명에게 썼어요')
    expect(progressText({ total: 4, written: 4 })).toBe('4명 모두에게 썼어요')
    expect(progressText({ total: 0, written: 0 })).toBe('0명 중 0명에게 썼어요')
  })

  it('marks a card once written, with the number of papers from the second on', () => {
    expect(writtenMark(undefined)).toBeNull()
    expect(writtenMark(0)).toBeNull()
    expect(writtenMark(1)).toBe('✓ 썼어요')
    expect(writtenMark(3)).toBe('✉️ 3통')
  })
})
