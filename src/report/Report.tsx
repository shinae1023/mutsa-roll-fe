import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getAddedPhotos, type AddedPhoto } from '../api'
import type { Member } from '../types'
import Arrival from './Arrival'
import { EVENTS, SOUNDTRACK } from './content'
import { Ambience } from './ambience'
import { Particles, useSoundtrack } from './effects'
import Ending from './Ending'
import { useReportFonts } from './fonts'
import Memories from './Memories'
import Opening from './Opening'
import { withAddedPhotos } from './photos'
import Player from './Player'
import { REPORT_LABEL } from './ui'

type Phase = 'arrival' | 'opening' | 'list' | 'player' | 'ending'

/**
 * The year-end report, over the whole app: the envelope arriving, the year in numbers, the memories one by one, and
 * the end credits. A modal dialog, so the app underneath can be neither seen by screen readers nor tapped.
 */
export default function Report({
  member,
  onClose,
  onGo,
}: {
  member: Member
  /** Closed, from anywhere in it. */
  onClose: () => void
  /** Closed by the last button, which leads somewhere in the app. */
  onGo: (hash: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [phase, setPhase] = useState<Phase>('arrival')
  const [playing, setPlaying] = useState(0)
  /** Where the tapped card was, for the player to grow out of (and back into). */
  const origin = useRef<{ index: number; rect: DOMRect } | null>(null)
  const listScroll = useRef(0)
  const shownTitles = useRef(new Set<number>())
  const [closingPlayer, setClosingPlayer] = useState(false)
  const [returnTo, setReturnTo] = useState<number | null>(null)
  const [fromOpening, setFromOpening] = useState(false)
  // Photos members added to 종무식; the other memories are as built.
  const [added, setAdded] = useState<AddedPhoto[]>([])
  const events = useMemo(() => withAddedPhotos(EVENTS, added), [added])

  useEffect(() => {
    let live = true
    getAddedPhotos().then(
      (photos) => live && setAdded(photos),
      () => {},
    )
    return () => {
      live = false
    }
  }, [])

  useSoundtrack(SOUNDTRACK, phase !== 'arrival')
  // The envelope waits a moment for the report's type, so that no title changes font while it moves in.
  const fontsReady = useReportFonts()

  useEffect(() => {
    const el = dialog.current!
    if (!el.open) el.showModal()
    document.body.classList.add('modal-open')
    return () => {
      document.body.classList.remove('modal-open')
      if (el.open) el.close()
    }
  }, [])

  const toList = useCallback((from?: number) => {
    setReturnTo(from ?? null)
    setPhase('list')
  }, [])

  const closePlayer = useCallback(() => setClosingPlayer(true), [])

  // Escape: out of the player back to the memories, otherwise out of the report.
  const back = () => {
    if (phase === 'player') closePlayer()
    else onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="rp"
      aria-label={REPORT_LABEL}
      onCancel={(event) => {
        // A file picker closed without a photo fires 'cancel' too, bubbling up from its <input>: not an Escape.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        back()
      }}
      // Closed by the browser itself (a second Escape in some browsers): the report is gone.
      onClose={() => {
        if (!dialog.current?.open) onClose()
      }}
    >
      <div className="rp-column">
        {phase === 'arrival' && fontsReady && (
          <Arrival
            onOpen={() => {
              setFromOpening(true)
              setPhase('opening')
            }}
            onSkip={onClose}
          />
        )}
        {phase === 'opening' && <Opening onDone={() => toList()} />}
        {phase === 'opening' && fromOpening && (
          // The letter has just burst: its flash fades into the first slide while the shards fly out over it.
          <div className="rp-aftermath" aria-hidden="true">
            <div className="rp-aftermath-flash" />
            <div className="rp-aftermath-shock" />
            <Particles kind="shatter" />
          </div>
        )}
        {phase === 'list' && (
          <Memories
            events={events}
            onAdded={(photo) => setAdded((photos) => [...photos, photo])}
            enter={fromOpening}
            returnTo={returnTo}
            scroll={listScroll}
            shownTitles={shownTitles.current}
            onPlay={(index, rect) => {
              origin.current = { index, rect }
              setFromOpening(false)
              setPlaying(index)
              setClosingPlayer(false)
              setPhase('player')
            }}
            onEnding={() => setPhase('ending')}
            onClose={onClose}
          />
        )}
        {phase === 'player' && (
          <Player
            key={playing}
            events={events}
            index={playing}
            origin={origin.current?.index === playing ? origin.current.rect : null}
            closing={closingPlayer}
            onClose={closePlayer}
            onClosed={() => {
              setClosingPlayer(false)
              toList(playing)
            }}
            onNext={() => {
              if (playing + 1 < events.length) setPlaying(playing + 1)
              else setPhase('ending')
            }}
            onEnding={() => setPhase('ending')}
            onDeleted={(id) => setAdded((photos) => photos.filter((p) => p.id !== id))}
          />
        )}
        {phase === 'ending' && (
          <Ending
            member={member}
            onGo={onGo}
            onClose={onClose}
            onReplay={() => {
              setFromOpening(false)
              toList()
            }}
          />
        )}
        {/* String lights only where nothing sits along the top edge (not over the stories' buttons). */}
        <Ambience lights={phase === 'arrival' || phase === 'list' || phase === 'ending'} />
      </div>
    </dialog>
  )
}
