import { useEffect, useState } from 'react'
import {
  clearSession,
  fetchFresh,
  forgetAnswers,
  getMyPapers,
  getMyPublicLetters,
  getPublicTree,
  getRecipients,
  getReveal,
  getSession,
  getTree,
  SESSION_KEY,
  setSessionEndHandler,
  type Session,
} from './api'
import { Badges } from './components'
import { clearAllDrafts } from './draft'
import { ADMIN_HASH, screenOf, TABS } from './routes'
import Admin from './screens/Admin'
import ChangeCode from './screens/ChangeCode'
import Compose from './screens/Compose'
import Login from './screens/Login'
import Mine from './screens/Mine'
import People from './screens/People'
import PublicTree from './screens/PublicTree'
import TreeScreen from './screens/TreeScreen'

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

function logout() {
  clearAllDrafts()
  location.replace('#/people')
  clearSession()
}

export default function App() {
  const [session, setSession] = useState<Session | null>(getSession)
  // The screen on which the code was just changed; the notice goes away once another screen is opened.
  const [codeChangedOn, setCodeChangedOn] = useState<string | null>(null)
  const hash = useHash()

  useEffect(() => {
    setSessionEndHandler(() => setSession(null))
    // Another tab logged in or out.
    const sync = (event: StorageEvent) => {
      if (event.key === SESSION_KEY || event.key === null) {
        forgetAnswers()
        setSession(getSession())
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  // Fetch every tab's data in parallel once in, so the first switch to each tab does not wait for the server either.
  const ready = session !== null && !session.mustChangeCode
  useEffect(() => {
    if (!ready) return
    const fetchers: (() => Promise<unknown>)[] = [getRecipients, getMyPapers, getMyPublicLetters, getTree, getPublicTree, getReveal]
    for (const fetcher of fetchers) void fetchFresh(fetcher).catch(() => {})
  }, [ready, session?.refreshToken])

  return (
    <>
      <div className="snow" aria-hidden="true" />
      {!session ? (
        <Login onLogin={setSession} />
      ) : session.mustChangeCode ? (
        // Until a 아기사자 has chosen their own code, there is no way into the app but this.
        <ChangeCode
          session={session}
          onChanged={(changed) => {
            setCodeChangedOn(location.hash)
            setSession(changed)
          }}
          onLogout={logout}
        />
      ) : (
        <Main
          key={session.member.id}
          session={session}
          hash={hash}
          codeChanged={codeChangedOn === hash}
          dismissCodeChanged={() => setCodeChangedOn(null)}
        />
      )}
    </>
  )
}

function Main({
  session: { member },
  hash,
  codeChanged,
  dismissCodeChanged,
}: {
  session: Session
  hash: string
  codeChanged: boolean
  dismissCodeChanged: () => void
}) {
  const screen = screenOf(hash, member.president)
  const writing = screen.kind === 'write'
  const tab = screen.kind === 'tab' ? screen.hash : null

  // Somebody else typing the president's page: the address goes back to the first tab, which is what they see.
  useEffect(() => {
    if (hash === ADMIN_HASH && screen.kind !== 'admin') location.replace(TABS[0].hash)
  }, [hash, screen.kind])

  return (
    <div className={writing ? 'app' : 'app with-tabs'}>
      <header className="topbar">
        <div className="who">
          <span className="who-name">{member.name}</span>
          <Badges member={member} />
        </div>
        <div className="topbar-actions">
          {member.president && (
            <a
              className="button ghost"
              href={ADMIN_HASH}
              aria-current={screen.kind === 'admin' ? 'page' : undefined}
            >
              ⚙️ 관리
            </a>
          )}
          <button type="button" className="button ghost" onClick={logout}>
            로그아웃
          </button>
        </div>
      </header>

      <main>
        {codeChanged && (
          <div className="notice success code-changed" role="status">
            <p>입장코드를 바꿨어요. 다음부터 새 코드로 들어오세요.</p>
            <button type="button" className="button ghost" onClick={dismissCodeChanged}>
              확인
            </button>
          </div>
        )}
        {screen.kind === 'write' ? (
          <Compose key={screen.target} authorId={member.id} target={screen.target} />
        ) : screen.kind === 'admin' ? (
          <Admin />
        ) : tab === '#/mine' ? (
          <Mine />
        ) : tab === '#/tree' ? (
          <TreeScreen memberId={member.id} memberName={member.name} />
        ) : tab === '#/public' ? (
          <PublicTree memberId={member.id} />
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
