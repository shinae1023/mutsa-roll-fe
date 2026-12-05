/**
 * The reveal time as the president sets it: always Korean time (UTC+9, no daylight saving), whatever the phone's own
 * time zone. Computed by hand from the instant, so neither the phone's zone nor its Intl data changes the result.
 */
const KST_MS = 9 * 3600_000
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

const two = (n: number) => String(n).padStart(2, '0')

/** The Korean calendar fields of an instant. */
function kstFields(at: Date | number) {
  const shifted = new Date((typeof at === 'number' ? at : at.getTime()) + KST_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  }
}

/** The values of a date and a time input showing this instant in Korean time: "2026-12-17" and "18:00". */
export function toKstInputs(at: Date | number): { date: string; time: string } {
  const { year, month, day, hour, minute } = kstFields(at)
  return { date: `${year}-${two(month)}-${two(day)}`, time: `${two(hour)}:${two(minute)}` }
}

/**
 * The instant a date and a time input mean, read as Korean time: "2026-12-17T18:00:00+09:00". Null if either is empty
 * or not a real date and time (what a browser without date inputs could let through).
 */
export function fromKstInputs(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim())
  const t = /^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(time.trim())
  if (!d || !t) return null
  const [year, month, day, hour, minute] = [d[1], d[2], d[3], t[1], t[2]].map(Number)
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59) return null
  // Rejects 2월 30일 and the like: the day must survive a round trip through the calendar.
  if (new Date(Date.UTC(year, month - 1, day)).getUTCDate() !== day) return null
  return `${d[1]}-${d[2]}-${d[3]}T${t[1]}:${t[2]}:00+09:00`
}

/** "2026년 12월 17일 (목) 오후 6:00" in Korean time. */
export function formatKst(at: Date | number): string {
  const { year, month, day, weekday, hour, minute } = kstFields(at)
  const period = hour < 12 ? '오전' : '오후'
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  return `${year}년 ${month}월 ${day}일 (${WEEKDAYS[weekday]}) ${period} ${h12}:${two(minute)}`
}

/** "12월 17일 (목) 오후 6시", or "12월 17일 (목) 오후 6시 30분", in Korean time: for sentences shown to everyone. */
export function formatRevealDay(at: Date | number): string {
  const { month, day, weekday, hour, minute } = kstFields(at)
  const period = hour < 12 ? '오전' : '오후'
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  return `${month}월 ${day}일 (${WEEKDAYS[weekday]}) ${period} ${h12}시${minute === 0 ? '' : ` ${minute}분`}`
}

/** The hint over a letter to everyone; without the reveal time yet, the planned one. */
export function publicLetterHint(revealAt: Date | number | null): string {
  const when = revealAt === null ? '12월 17일 18:00' : formatRevealDay(revealAt)
  return `${when}에 공용 트리가 열리면 모두가 함께 읽어요`
}

/** "…로" or "…으로" after a time from formatKst: "6:00" reads 여섯 시, "6:30" reads 여섯 시 삼십 분. */
function withRo(at: Date | number): string {
  return `${formatKst(at)}${kstFields(at).minute === 0 ? '로' : '으로'}`
}

/**
 * What the president is asked before a new reveal time is saved, with what it does to everyone: a time already past
 * opens the trees and closes writing at once; a future time for trees already open locks them again.
 */
export function confirmRevealChange(next: number, current: number, now: number): string {
  const question = `공개 시각을 ${withRo(next)} 바꿀까요?`
  if (next <= now) return current <= now ? question : `${question}\n지금 바로 트리가 열리고 편지 쓰기가 마감돼요.`
  if (current <= now) return `${question}\n열려 있던 트리가 다시 잠기고 편지를 다시 쓸 수 있어요.`
  return question
}

/** The same for going back to the default time. */
export function confirmRevealReset(defaultAt: number, current: number, now: number): string {
  const question = `공개 시각을 기본값(${formatKst(defaultAt)})으로 되돌릴까요?`
  if (defaultAt <= now && current > now) return `${question}\n지금 바로 트리가 열리고 편지 쓰기가 마감돼요.`
  if (defaultAt > now && current <= now) return `${question}\n열려 있던 트리가 다시 잠기고 편지를 다시 쓸 수 있어요.`
  return question
}
