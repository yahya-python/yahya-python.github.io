import { CommitmentKind, DifficultyLevel, StudyCommitment } from '../types/domain';
import { getLocalDateKey } from './timeFormat';

export type CommitmentSortMode = 'closest' | 'farthest' | 'hardest' | 'easiest';

export const COMMITMENT_KIND_LABELS: Record<CommitmentKind, string> = {
  exam: 'امتحان / فرض محروس',
  exercise: 'تمارين / سلسلة',
  homework: 'فرض منزلي / واجب',
  revision: 'تلخيص / مراجعة',
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  1: 'سهل',
  2: 'متوسط',
  3: 'صعب',
  4: 'صعب جداً',
};

export function diffDaysFromToday(dueDateKey: string, todayKey: string = getLocalDateKey()): number {
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [dy, dm, dd] = dueDateKey.split('-').map(Number);
  if (!ty || !tm || !td || !dy || !dm || !dd) return 0;

  const todayUtc = Date.UTC(ty, tm - 1, td);
  const dueUtc = Date.UTC(dy, dm - 1, dd);
  return Math.round((dueUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function getRelativeDueInfo(
  dueDateKey: string,
  todayKey: string = getLocalDateKey()
): { label: string; urgency: 'overdue' | 'soon' | 'normal' } {
  const diff = diffDaysFromToday(dueDateKey, todayKey);
  if (diff < 0) {
    const abs = Math.abs(diff);
    return {
      label: abs === 1 ? 'متأخر بيوم واحد' : `متأخر بـ ${abs} أيام`,
      urgency: 'overdue',
    };
  }
  if (diff === 0) return { label: 'موعده اليوم', urgency: 'overdue' };
  if (diff === 1) return { label: 'غداً', urgency: 'soon' };
  if (diff === 2) return { label: 'بعد يومين', urgency: 'soon' };
  if (diff <= 10) return { label: `بعد ${diff} أيام`, urgency: diff <= 3 ? 'soon' : 'normal' };
  return { label: `بعد ${diff} يوماً`, urgency: 'normal' };
}

export function sortCommitments(
  items: StudyCommitment[],
  mode: CommitmentSortMode
): StudyCommitment[] {
  return [...items].sort((a, b) => {
    if (mode === 'closest') {
      const dateCmp = a.dueDate.localeCompare(b.dueDate);
      return dateCmp !== 0 ? dateCmp : b.difficulty - a.difficulty;
    }
    if (mode === 'farthest') {
      const dateCmp = b.dueDate.localeCompare(a.dueDate);
      return dateCmp !== 0 ? dateCmp : b.difficulty - a.difficulty;
    }
    if (mode === 'hardest') {
      const diffCmp = b.difficulty - a.difficulty;
      return diffCmp !== 0 ? diffCmp : a.dueDate.localeCompare(b.dueDate);
    }
    // easiest
    const diffCmp = a.difficulty - b.difficulty;
    return diffCmp !== 0 ? diffCmp : a.dueDate.localeCompare(b.dueDate);
  });
}
