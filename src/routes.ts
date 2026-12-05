/** The four tabs, short enough to sit side by side on the narrowest phone. */
export const TABS = [
  { hash: '#/people', label: '편지 쓰기', icon: '✍️' },
  { hash: '#/mine', label: '내가 쓴 편지', icon: '📮' },
  { hash: '#/tree', label: '내 트리', icon: '🎄' },
  { hash: '#/public', label: '공용 트리', icon: '🌲' },
]

export const ADMIN_HASH = '#/admin'

export type Screen =
  | { kind: 'write'; target: number | 'all' }
  | { kind: 'admin' }
  | { kind: 'tab'; hash: string }

/**
 * The screen a hash route shows: #/write/12 writes to member 12, #/write/all to everyone, #/admin is the president's
 * page (not a tab), and anything else unknown is the first tab. Only the president gets #/admin; for anybody else it
 * is the first tab as well (the server refuses them anyway).
 */
export function screenOf(hash: string, president: boolean): Screen {
  const written = /^#\/write\/(\d+|all)$/.exec(hash)?.[1]
  if (written !== undefined) return { kind: 'write', target: written === 'all' ? 'all' : Number(written) }
  if (hash === ADMIN_HASH && president) return { kind: 'admin' }
  return { kind: 'tab', hash: TABS.find((t) => t.hash === hash)?.hash ?? TABS[0].hash }
}
