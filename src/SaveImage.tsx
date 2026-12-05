import { useRef, useState } from 'react'
import { deliverImages, renderLetterImages, type ImageLetter } from './letterImageRender'
import { imageFileName } from './letterImage'

type State =
  | { kind: 'idle' }
  | { kind: 'working' }
  /** Made, but the browser wants another tap before it opens the share sheet. */
  | { kind: 'ready'; files: File[] }
  | { kind: 'done'; message: string }
  | { kind: 'error'; message: string }

/**
 * A button that saves letters as pictures: on a phone through the share sheet (iOS: "이미지 저장" puts them in the
 * photo album), elsewhere as downloads. What happened is said right under it.
 */
export function SaveImageButton({
  label,
  name,
  suffix,
  title,
  letters,
}: {
  label: string
  /** Whose letters: goes into the file name. */
  name: string
  /** The file name ends with this; several pages are numbered after it. */
  suffix: string | null
  /** A title over the letters (on every page). */
  title?: string
  letters: () => ImageLetter[]
}) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const busy = useRef(false)

  const deliver = async (files: File[]) => {
    const result = await deliverImages(files, '롤링페이퍼')
    if (result === 'needs-tap') {
      setState({ kind: 'ready', files })
      return
    }
    if (result === 'cancelled') {
      setState({ kind: 'idle' })
      return
    }
    const pages = files.length > 1 ? ` (${files.length}장)` : ''
    setState({
      kind: 'done',
      message: result === 'shared' ? `이미지를 내보냈어요${pages} 📸` : `이미지를 저장했어요${pages} 📸`,
    })
  }

  const save = async () => {
    if (busy.current) return
    busy.current = true
    try {
      if (state.kind === 'ready') {
        await deliver(state.files)
        return
      }
      setState({ kind: 'working' })
      const blobs = await renderLetterImages({ title, letters: letters() })
      const files = blobs.map(
        (blob, i) =>
          new File([blob], imageFileName(name, suffix === null ? i + 1 : blobs.length > 1 ? `${suffix}-${i + 1}` : suffix), {
            type: 'image/png',
          }),
      )
      await deliver(files)
    } catch {
      setState({ kind: 'error', message: '이미지를 만들지 못했어요. 잠시 후 다시 시도해 주세요.' })
    } finally {
      busy.current = false
    }
  }

  return (
    <div className="save-image">
      <button type="button" className="button wide save-image-button" onClick={save} disabled={state.kind === 'working'}>
        {state.kind === 'working' ? '이미지 만드는 중…' : state.kind === 'ready' ? '📥 준비 완료! 눌러서 저장하기' : label}
      </button>
      {state.kind === 'ready' && (
        <p className="save-note" role="status">
          이미지가 준비됐어요. 한 번 더 눌러 저장해 주세요.
        </p>
      )}
      {state.kind === 'done' && (
        <p className="save-note success" role="status">
          {state.message}
        </p>
      )}
      {state.kind === 'error' && (
        <p className="save-note error" role="alert">
          {state.message}
        </p>
      )}
    </div>
  )
}
