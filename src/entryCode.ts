/** A code that a 아기사자 chooses: six digits, the first not 0 (the server checks the same). */
export const ENTRY_CODE_PATTERN = /^[1-9][0-9]{5}$/

export const isValidEntryCode = (code: string): boolean => ENTRY_CODE_PATTERN.test(code)

/** What is wrong with a chosen code, in words; null while it is fine or still empty. */
export function entryCodeProblem(code: string): string | null {
  if (code === '') return null
  if (!/^[0-9]*$/.test(code)) return '숫자만 입력해 주세요.'
  if (code.startsWith('0')) return '첫 자리는 0이 될 수 없어요.'
  if (code.length !== 6) return '6자리 숫자로 정해 주세요.'
  return null
}

/** What is wrong with the repeated code; null while it matches or is still empty. */
export function confirmProblem(code: string, confirm: string): string | null {
  if (confirm === '' || code === confirm) return null
  return '두 코드가 서로 달라요. 같은 코드를 한 번 더 입력해 주세요.'
}
