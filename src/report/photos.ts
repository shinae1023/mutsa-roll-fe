import { addedPhotoUrl, type AddedPhoto } from '../api'
import type { ReportEvent } from './content'

/** A memory as the report shows it: an open one (종무식) carries the photos members added, oldest first. */
export interface ShownEvent extends ReportEvent {
  /** The added photos, one for each of its photos (none for a memory with its own built-in photos). */
  added: AddedPhoto[]
}

export function withAddedPhotos(events: ReportEvent[], added: AddedPhoto[]): ShownEvent[] {
  return events.map((event) => {
    if (!event.open) return { ...event, added: [] }
    const photos = added.filter((p) => p.event === event.slug)
    return {
      ...event,
      photos: photos.map((p) => addedPhotoUrl(p.id)),
      captions: photos.map((p) => p.caption ?? `${p.uploaderName}님의 기록`),
      added: photos,
    }
  })
}

/** Phones send photos of several MB: shrunk to this many pixels on the long side, as JPEG. */
export const MAX_SIDE = 1440

/** A photo as it is sent: upright, at most MAX_SIDE pixels on its long side, a JPEG of a few hundred KB. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  // An <img> turns the photo upright by its EXIF orientation in every current browser (and decodes what the phone
  // offers: an iPhone hands over its HEIC photos as JPEG to a web page).
  const url = URL.createObjectURL(file)
  const img = new Image()
  try {
    img.src = url
    await img.decode()
  } finally {
    URL.revokeObjectURL(url)
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('could not encode the photo'))), 'image/jpeg', 0.82),
  )
}
