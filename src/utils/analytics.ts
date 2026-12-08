import { StudySession, StudyTask, VerifiedDayLog } from '../types/domain';
import { getCurrentWeekDateKeys, getLocalDateKey } from './timeFormat';

export interface DashboardMetrics {
  todayMinutes: number;
  weekMinutes: number;
  remainingTaskMinutes: number;
  completedTasksCount: number;
  totalTasksCount: number;
  completionPercentage: number;
  subjectBreakdown: Array<{ subject: string; minutes: number; percentage: number }>;
  streakDays: number;
  isTodayVerified: boolean;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + deltaDays);
  return getLocalDateKey(date);
}

/**
 * Calculates consecutive AI-verified days.
 * A day is NEVER counted in the streak unless it exists in verifiedLogs.
 */
export function calculateVerifiedStreak(
  verifiedLogs: VerifiedDayLog[],
  todayKey: string = getLocalDateKey()
): { streakDays: number; isTodayVerified: boolean } {
  const verifiedDates = new Set(verifiedLogs.map((log) => log.dateKey));
  const isTodayVerified = verifiedDates.has(todayKey);

  let cursor = isTodayVerified ? todayKey : shiftDateKey(todayKey, -1);
  let streak = 0;

  while (verifiedDates.has(cursor)) {
    streak++;
    cursor = shiftDateKey(cursor, -1);
  }

  return { streakDays: streak, isTodayVerified };
}

export function computeDashboardMetrics(
  tasks: StudyTask[],
  sessions: StudySession[],
  verifiedLogs: VerifiedDayLog[]
): DashboardMetrics {
  const todayKey = getLocalDateKey();
  const weekKeys = new Set(getCurrentWeekDateKeys());

  let todayMinutes = 0;
  let weekMinutes = 0;
  const subjectTotals = new Map<string, number>();

  for (const session of sessions) {
    const mins = Math.max(0, session.completedMinutes);
    if (session.dateKey === todayKey) {
      todayMinutes += mins;
    }
    if (weekKeys.has(session.dateKey)) {
      weekMinutes += mins;
    }
    subjectTotals.set(session.subject, (subjectTotals.get(session.subject) ?? 0) + mins);
  }

  let remainingTaskMinutes = 0;
  let completedTasksCount = 0;

  for (const task of tasks) {
    if (task.completed) {
      completedTasksCount++;
    } else {
      const remaining = Math.max(0, task.estimatedMinutes - task.spentMinutes);
      remainingTaskMinutes += remaining;
    }
  }

  const totalTasksCount = tasks.length;
  const completionPercentage =
    totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

  const totalSubjectMinutes = Array.from(subjectTotals.values()).reduce((a, b) => a + b, 0);
  const subjectBreakdown = Array.from(subjectTotals.entries())
    .map(([subject, minutes]) => ({
      subject,
      minutes,
      percentage: totalSubjectMinutes > 0 ? Math.round((minutes / totalSubjectMinutes) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const { streakDays, isTodayVerified } = calculateVerifiedStreak(verifiedLogs, todayKey);

  return {
    todayMinutes,
    weekMinutes,
    remainingTaskMinutes,
    completedTasksCount,
    totalTasksCount,
    completionPercentage,
    subjectBreakdown,
    streakDays,
    isTodayVerified,
  };
}
