import { describe, expect, it } from 'vitest'
import type { AddedPhoto } from '../api'
import { EVENTS } from './content'
import { withAddedPhotos } from './photos'

const photo = (id: string, event: string, uploaderName: string, caption: string | null = null): AddedPhoto => ({
  id,
  event,
  caption,
  uploaderName,
  deletable: false,
})

describe('photos members add', () => {
  it('go to 종무식 only, the one open memory, in order, with who added them', () => {
    expect(EVENTS.filter((e) => e.open).map((e) => e.title)).toEqual(['종무식'])
    const added = [photo('a', 'closing', '김민준'), photo('b', 'mt', '이디자'), photo('c', 'closing', '박프론', '마지막 단체사진 🎄')]
    const events = withAddedPhotos(EVENTS, added)
    const closing = events.find((e) => e.slug === 'closing')!
    expect(closing.photos).toEqual(['/api/report/photos/a/image', '/api/report/photos/c/image'])
    expect(closing.captions).toEqual(['김민준님의 기록', '마지막 단체사진 🎄'])
    expect(closing.added.map((p) => p.id)).toEqual(['a', 'c'])
    // Every other memory keeps exactly its own photos.
    const mt = events.find((e) => e.slug === 'mt')!
    expect(mt.photos).toEqual(EVENTS.find((e) => e.slug === 'mt')!.photos)
    expect(mt.added).toEqual([])
  })

  it('leave 종무식 without photos until somebody adds one', () => {
    const closing = withAddedPhotos(EVENTS, []).find((e) => e.slug === 'closing')!
    expect(closing.photos).toEqual([])
    expect(closing.subtitle).toBe('멋사의 마지막을 기록해보세요')
  })
})
