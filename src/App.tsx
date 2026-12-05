import { lazy, Suspense, useEffect, useRef, useState } from 'react'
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
import { hasSeenReport, markReportSeen, REPORT_HASH } from './report/seen'
import { ADMIN_HASH, screenOf, tabOf, TABS, TREE_VIEWS } from './routes'
import Admin from './screens/Admin'
import ChangeCode from './screens/ChangeCode'
import Compose from './screens/Compose'
import Login from './screens/Login'
import Mine from './screens/Mine'
import People from './screens/People'
import PublicTree from './screens/PublicTree'
import TreeScreen from './screens/TreeScreen'

// The year-end report is big and seen rarely: loaded only when it is shown.
const Report = lazy(() => import('./report/Report'))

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
  // The tree tab goes back to whichever tree was looked at last.
  const [lastTree, setLastTree] = useState(TREE_VIEWS[0].hash)
  useEffect(() => {
    if (tab && tabOf(tab) === '#/tree') setLastTree(tab)
  }, [tab])

  // Somebody else typing the president's page: the address goes back to the first tab, which is what they see.
  useEffect(() => {
    if (hash === ADMIN_HASH && screen.kind !== 'admin') location.replace(TABS[0].hash)
  }, [hash, screen.kind])

  // The year-end report: on its own the first time on this phone, and any time again from #/report (not a tab; the
  // first tab stays underneath).
  const [reportArrived, setReportArrived] = useState(() => !hasSeenReport(member.id))
  const reportOpen = reportArrived || hash === REPORT_HASH
  // Opened from within the app, so that closing it can go back instead of adding another page to the history.
  const previousHash = useRef<string | null>(null)
  const reportFromApp = useRef(false)
  useEffect(() => {
    if (hash === REPORT_HASH) reportFromApp.current = previousHash.current !== null && previousHash.current !== REPORT_HASH
    previousHash.current = hash
  }, [hash])
  const leaveReport = (to?: string) => {
    markReportSeen(member.id)
    setReportArrived(false)
    if (hash === REPORT_HASH) {
      if (to) location.replace(to)
      else if (reportFromApp.current) history.back()
      else location.replace(TABS[0].hash)
    } else if (to && to !== location.hash) {
      location.hash = to
    }
  }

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
          <a className="button ghost report-link" href={REPORT_HASH} aria-label="연말 보고서 보기" title="2026 멋사 연말 보고서">
            <span aria-hidden="true">📮</span>
            <span className="report-link-text" aria-hidden="true">
              보고서
            </span>
          </a>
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
          <>
            <TreeSwitch current={tab} />
            <TreeScreen memberId={member.id} memberName={member.name} />
          </>
        ) : tab === '#/public' ? (
          <>
            <TreeSwitch current={tab} />
            <PublicTree memberId={member.id} />
          </>
        ) : (
          <People />
        )}
      </main>

      {reportOpen && (
        <Suspense fallback={null}>
          <Report member={member} onClose={() => leaveReport()} onGo={(to) => leaveReport(to)} />
        </Suspense>
      )}

      {!writing && (
        <nav className="tabs">
          {TABS.map((t) => (
            <a
              key={t.hash}
              href={t.hash === '#/tree' ? lastTree : t.hash}
              aria-current={tab && t.hash === tabOf(tab) ? 'page' : undefined}
            >
              <span aria-hidden="true">{t.icon}</span>
              {t.label}
            </a>
          ))}
        </nav>
      )}
    </div>
  )
}

/** My tree or the shared one, side by side at the top of the tree tab. */
function TreeSwitch({ current }: { current: string }) {
  return (
    <nav className="tree-switch" aria-label="트리 고르기">
      {TREE_VIEWS.map((v) => (
        <a
          key={v.hash}
          href={v.hash}
          // Switching trees replaces the address, so the back button leaves the tab instead of flipping between trees.
          onClick={(e) => {
            e.preventDefault()
            if (v.hash !== current) location.replace(v.hash)
          }}
          aria-current={v.hash === current ? 'page' : undefined}
        >
          <span aria-hidden="true">{v.icon}</span> {v.label}
        </a>
      ))}
    </nav>
  )
}
