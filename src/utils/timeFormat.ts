/**
 * Mandatory time formatting utilities.
 * Never display long durations as bare minutes (e.g. never "90 دقيقة" or "1440 دقيقة").
 * Every duration is formatted into clear hours and minutes in Arabic.
 */

export function formatMinutesText(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m === 0) return '0 دقيقة';
  if (m === 1) return '1 دقيقة';
  if (m === 2) return '2 دقيقة';
  if (m >= 3 && m <= 10) return `${m} دقائق`;
  return `${m} دقيقة`;
}

export function formatHoursText(hours: number): string {
  const h = Math.max(0, Math.floor(hours));
  if (h === 1) return '1 ساعة';
  return `${h} ساعات`;
}

export function formatDuration(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;

  if (hours === 0) {
    return formatMinutesText(minutes);
  }

  if (minutes === 0) {
    return formatHoursText(hours);
  }

  return `${formatHoursText(hours)} و ${formatMinutesText(minutes)}`;
}

export function formatCountdown(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  return `${hh}:${mm}:${ss}`;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentWeekDateKeys(reference: Date = new Date()): string[] {
  const base = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  // Monday as first day of school week (0 = Sun -> 6, 1 = Mon -> 0, ...)
  const dayOfWeek = (base.getDay() + 6) % 7;
  const monday = new Date(base);
  monday.setDate(base.getDate() - dayOfWeek);

  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    keys.push(getLocalDateKey(d));
  }
  return keys;
}

export function formatArabicDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('ar-MA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatArabicTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ar-MA', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
