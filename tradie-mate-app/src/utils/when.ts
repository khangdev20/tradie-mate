import { addMinutes, format, isSameDay, addDays, startOfMinute } from 'date-fns'

/** The first :00 or :30 after `now` — a sensible default for a new job. */
export function nextHalfHour(now: Date = new Date()): Date {
  return startOfMinute(addMinutes(now, 30 - (now.getMinutes() % 30)))
}

/** "Today, 8:00 AM", "Tomorrow, 2:30 PM", "Thu 17 Dec, 9:00 AM". */
export function formatWhen(date: Date, now: Date = new Date()): string {
  const day = isSameDay(date, now)
    ? 'Today'
    : isSameDay(date, addDays(now, 1))
      ? 'Tomorrow'
      : format(date, 'EEE d MMM')
  return `${day}, ${format(date, 'h:mm a')}`
}

/** "45 min", "1 hr", "1 hr 30 min". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours ? `${hours} hr` : '', rest ? `${rest} min` : ''].filter(Boolean).join(' ')
}
