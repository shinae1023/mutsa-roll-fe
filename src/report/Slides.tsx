import { useState } from 'react'
import type { ReportEvent } from './content'
import { formatEventDate, type MemorySlide } from './logic'
import { Burst, colorsOf, vars } from './ui'
import './slides.css'

/**
 * One slide of a memory: the title over the cover, a photo slowly zooming and panning (Ken Burns), a collage of
 * polaroids, or the card leading on to the next memory. A slide coming in fades, slides or zooms in over the last one.
 */
export function SlideView({
  slide,
  event,
  next,
  entering,
  back,
  onNext,
  onList,
}: {
  slide: MemorySlide
  event: ReportEvent
  next: ReportEvent | undefined
  entering: boolean
  back: boolean
  onNext: () => void
  onList: () => void
}) {
  const enter = slide.kind === 'photo' || slide.kind === 'collage' ? slide.enter : 'fade'
  const className = `rp-slide rp-slide-${slide.kind}${entering ? ` enter-${enter}${back ? ' from-left' : ''}` : ''}`
  const alt = (photo: number) => `${event.title} 사진 ${photo + 1}`
  // Coming in over the last slide: a glint of gold light and a little burst of sparkles.
  const glint = entering && (
    <div className="rp-glint" aria-hidden="true">
      <Burst reach={70} rays={10} />
    </div>
  )

  if (slide.kind === 'title') {
    return (
      <div className={className}>
        {event.photos[0] && (
          <div className="rp-kb m-0">
            <img src={event.photos[0]} alt={alt(0)} decoding="async" />
          </div>
        )}
        <div className="rp-slide-shade" />
        <Leaks />
        <div className="rp-title-block">
          <span className="rp-title-emoji" aria-hidden="true">
            {event.emoji}
          </span>
          <h3 className="rp-title rp-foil">{event.title}</h3>
          <p className="rp-title-date">{formatEventDate(event.date)}</p>
          <p className="rp-title-sub">{event.subtitle}</p>
        </div>
        {glint}
      </div>
    )
  }

  if (slide.kind === 'photo') {
    return (
      <div className={className}>
        <KenBurns src={event.photos[slide.photo]} alt={alt(slide.photo)} motion={slide.motion} />
        <div className="rp-slide-shade soft" />
        <Leaks />
        {slide.caption && <Caption text={slide.caption} />}
        {glint}
      </div>
    )
  }

  if (slide.kind === 'collage') {
    return (
      <div className={className}>
        <div className="rp-collage-bg" />
        <div className={`rp-collage n-${slide.photos.length}`}>
          {slide.photos.map((p, k) => (
            <span key={p} className="rp-tile" style={vars({ '--k': k })}>
              <img src={event.photos[p]} alt={alt(p)} decoding="async" />
            </span>
          ))}
        </div>
        <Leaks />
        {slide.caption && <Caption text={slide.caption} />}
        {glint}
      </div>
    )
  }

  return (
    <div className={className}>
      <div className="rp-next-bg" style={next ? colorsOf(next) : undefined}>
        {next?.photos[0] && <img src={next.photos[0]} alt="" decoding="async" />}
      </div>
      <div className="rp-next">
        {next ? (
          <>
            <p className="rp-kicker">다음 추억</p>
            <p className="rp-next-title rp-foil">{next.title}</p>
            <p className="rp-next-date">{formatEventDate(next.date)}</p>
            <button type="button" className="rp-cta" onClick={onNext}>
              ▶ 다음 추억 보기
            </button>
          </>
        ) : (
          <>
            <p className="rp-kicker">모든 추억을 다 봤어요</p>
            <p className="rp-next-title rp-foil">고마웠던 사람들</p>
            <button type="button" className="rp-cta" onClick={onNext}>
              🎬 엔딩 크레딧 보기
            </button>
          </>
        )}
        <button type="button" className="rp-ghost" onClick={onList}>
          추억 목록으로
        </button>
        <p className="rp-next-hint">잠시 뒤 저절로 이어져요</p>
      </div>
      {glint}
    </div>
  )
}

/** A soft gold vignette and two warm light leaks drifting slowly over the photo, like film. */
function Leaks() {
  return (
    <div className="rp-leaks" aria-hidden="true">
      <span className="rp-leak a" />
      <span className="rp-leak b" />
    </div>
  )
}

function Caption({ text }: { text: string }) {
  const words = text.split(' ')
  return (
    <p className="rp-caption">
      {words.map((word, i) => (
        <span key={i}>
          <span className="rp-caption-word" style={vars({ '--i': i })}>
            {word}
          </span>
          {i < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </p>
  )
}

/**
 * A photo slowly zooming and panning. A landscape photo is shown whole, not cropped to the tall screen, over a blurred
 * copy of itself, so a group photo keeps everyone in it.
 */
function KenBurns({ src, alt, motion }: { src: string; alt: string; motion: number }) {
  const [wide, setWide] = useState(false)
  return (
    <div className={`rp-kb m-${motion}${wide ? ' wide' : ''}`}>
      {wide && <img className="rp-kb-backdrop" src={src} alt="" aria-hidden="true" decoding="async" />}
      <img
        className="rp-kb-photo"
        src={src}
        alt={alt}
        decoding="async"
        onLoad={(e) => setWide(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight)}
      />
    </div>
  )
}
