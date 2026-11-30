/** Days, hours, minutes and seconds left, rounded up so it reads 00:00:00 only at the very moment of the reveal. */
export function splitRemaining(ms: number): { days: number; hours: number; minutes: number; seconds: number } {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3_600),
    minutes: Math.floor((total % 3_600) / 60),
    seconds: total % 60,
  }
}

const two = (n: number) => String(n).padStart(2, '0')

/** "16일 05:12:09", or just "05:12:09" on the last day. */
export function formatRemaining(ms: number): string {
  const { days, hours, minutes, seconds } = splitRemaining(ms)
  const clock = `${two(hours)}:${two(minutes)}:${two(seconds)}`
  return days > 0 ? `${days}일 ${clock}` : clock
}

/** "12월 17일 오후 6시" in Korean time, whatever the phone's time zone. */
export function formatRevealAt(revealAt: Date): string {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: revealAt.getUTCMinutes() === 0 ? undefined : '2-digit',
  }).format(revealAt)
}
