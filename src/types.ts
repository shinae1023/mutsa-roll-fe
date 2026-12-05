export type Part = 'PLANNING_DESIGN' | 'FRONTEND' | 'BACKEND'

export interface Member {
  id: number
  name: string
  /** Every member has a part, the president included. */
  part: Part
  staff: boolean
  /** The president is identified by this flag alone, never by the part. */
  president: boolean
}

export type Stationery = 'SNOWY_NIGHT' | 'HOLLY' | 'GINGERBREAD'

export interface WrittenPaper {
  id: string
  recipientId: number
  content: string
  stationery: Stationery
  anonymous: boolean
}

export interface MyPaper {
  id: string
  recipient: Member
  content: string
  stationery: Stationery
  anonymous: boolean
  createdAt: string
}

export interface ReceivedCard {
  id: string
  content: string
  stationery: Stationery
  /** Absent for an anonymous paper. */
  senderName?: string
  /** Whether the recipient hung it on the public tree too. */
  shared: boolean
}

/** A letter to everyone, for the public tree. */
export interface PublicLetter {
  id: string
  content: string
  stationery: Stationery
  anonymous: boolean
}

export interface MyPublicLetter extends PublicLetter {
  createdAt: string
}

/** A card on the public tree: a letter to everyone, or a paper its recipient chose to share. */
export interface PublicCard {
  id: string
  kind: 'LETTER' | 'SHARED'
  content: string
  stationery: Stationery
  /** Absent for an anonymous letter or paper. */
  senderName?: string
  /** Only on a shared paper: who received it. */
  recipientName?: string
}

export const PARTS: Part[] = ['PLANNING_DESIGN', 'FRONTEND', 'BACKEND']

export const PART_LABEL: Record<Part, string> = {
  PLANNING_DESIGN: '기획/디자인',
  FRONTEND: '프론트엔드',
  BACKEND: '백엔드',
}

export const STATIONERY: { id: Stationery; label: string; icon: string }[] = [
  { id: 'SNOWY_NIGHT', label: '눈 오는 밤', icon: '❄️' },
  { id: 'HOLLY', label: '호랑가시나무', icon: '🌿' },
  { id: 'GINGERBREAD', label: '진저브레드', icon: '🍪' },
]
