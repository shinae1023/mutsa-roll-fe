import { useEffect, useState } from 'react'
import { clearSession, getSession, SESSION_KEY, setSessionEndHandler, type Session } from './api'
import { Badges } from './components'
import { clearAllDrafts } from './draft'
import Compose from './screens/Compose'
import Login from './screens/Login'
import Mine from './screens/Mine'
import People from './screens/People'
import TreeScreen from './screens/TreeScreen'

const TABS = [
  { hash: '#/people', label: '편지 쓰기', icon: '✍️' },
  { hash: '#/mine', label: '내가 쓴 롤링페이퍼', icon: '📮' },
  { hash: '#/tree', label: '내 트리', icon: '🎄' },
]

/** Hash routes, so that the phone's back button moves between screens instead of leaving the app. */
function useHash(): string {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const update = () => {
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return hash
}

export default function App() {
  const [session, setSession] = useState<Session | null>(getSession)
  const hash = useHash()

  useEffect(() => {
    setSessionEndHandler(() => setSession(null))
    // Another tab logged in or out.
    const sync = (event: StorageEvent) => {
      if (event.key === SESSION_KEY || event.key === null) setSession(getSession())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  return (
    <>
      <div className="snow" aria-hidden="true" />
      {session ? <Main key={session.member.id} session={session} hash={hash} /> : <Login onLogin={setSession} />}
    </>
  )
}

function Main({ session: { member }, hash }: { session: Session; hash: string }) {
  const recipientId = Number(/^#\/write\/(\d+)$/.exec(hash)?.[1] ?? NaN)
  const writing = !Number.isNaN(recipientId)
  const tab = TABS.find((t) => t.hash === hash)?.hash ?? '#/people'

  const logout = () => {
    clearAllDrafts()
    location.replace('#/people')
    clearSession()
  }

  return (
    <div className={writing ? 'app' : 'app with-tabs'}>
      <header className="topbar">
        <div className="who">
          <span className="who-name">{member.name}</span>
          <Badges member={member} />
        </div>
        <button type="button" className="button ghost" onClick={logout}>
          로그아웃
        </button>
      </header>

      <main>
        {writing ? (
          <Compose key={recipientId} authorId={member.id} recipientId={recipientId} />
        ) : tab === '#/mine' ? (
          <Mine />
        ) : tab === '#/tree' ? (
          <TreeScreen memberId={member.id} />
        ) : (
          <People />
        )}
      </main>

      {!writing && (
        <nav className="tabs">
          {TABS.map((t) => (
            <a key={t.hash} href={t.hash} aria-current={t.hash === tab ? 'page' : undefined}>
              <span aria-hidden="true">{t.icon}</span>
              {t.label}
            </a>
          ))}
        </nav>
      )}
    </div>
  )
}
