import {
  AISettings,
  AppDataState,
  DeepFocusState,
  DistractionItem,
  StudyCommitment,
  StudySession,
  StudyTask,
  ThemeMode,
  VerifiedDayLog,
} from '../types/domain';
import { getLocalDateKey } from '../utils/timeFormat';

const STORAGE_KEY = 'masar_altarkiz_1bac_sm_v1';

export interface StorageRepository {
  load(): AppDataState;
  save(state: AppDataState): void;
  clear(): void;
}

const DEFAULT_AI_SETTINGS: AISettings = {
  provider: 'mock',
  apiKey: '',
  model: 'gemini-2.5-flash',
};

export const DEFAULT_DEEP_FOCUS: DeepFocusState = {
  active: false,
  taskId: null,
  stage: 'studying',
  startedAt: null,
  tabSwitchesDetected: 0,
};

export function createInitialState(): AppDataState {
  const today = new Date();
  const inThreeDays = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3);
  const inSevenDays = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);

  return {
    tasks: [
      {
        id: 'seed-task-1',
        title: 'حل سلسلة تمارين مبادئ في المنطق',
        subject: 'الرياضيات',
        isCustomSubject: false,
        effort: 'high',
        estimatedMinutes: 90,
        spentMinutes: 0,
        completed: false,
        inProgress: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'seed-task-2',
        title: 'مراجعة درس الشغل والطاقة الحركية',
        subject: 'الفيزياء والكيمياء',
        isCustomSubject: false,
        effort: 'medium',
        estimatedMinutes: 75,
        spentMinutes: 0,
        completed: false,
        inProgress: false,
        createdAt: new Date().toISOString(),
      },
    ],
    sessions: [],
    distractions: [],
    verifiedLogs: [],
    commitments: [
      {
        id: 'seed-commit-1',
        title: 'الفرض المحروس 1: المنطق والدوال العددية',
        kind: 'exam',
        subject: 'الرياضيات',
        dueDate: getLocalDateKey(inSevenDays),
        difficulty: 4,
        estimatedMinutes: 180,
        notes: 'التركيز على البرهان بالترجع والاستدلال بالخلف',
        completed: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'seed-commit-2',
        title: 'سلسلة تمارين الشغل والقدرة',
        kind: 'exercise',
        subject: 'الفيزياء والكيمياء',
        dueDate: getLocalDateKey(inThreeDays),
        difficulty: 2,
        estimatedMinutes: 90,
        notes: 'إنجاز التمارين من 1 إلى 6 قبل الحصة',
        completed: false,
        createdAt: new Date().toISOString(),
      },
    ],
    aiSettings: DEFAULT_AI_SETTINGS,
    deepFocus: DEFAULT_DEEP_FOCUS,
    theme: 'dark',
  };
}

/**
 * Clean LocalStorageRepository implementing StorageRepository
 * so the app can later swap to a REST/GraphQL/Supabase database adapter cleanly.
 */
export class LocalStorageRepository implements StorageRepository {
  private readonly key: string;

  constructor(key: string = STORAGE_KEY) {
    this.key = key;
  }

  load(): AppDataState {
    try {
      const raw = window.localStorage.getItem(this.key);
      if (!raw) {
        return createInitialState();
      }
      const parsed = JSON.parse(raw) as Partial<AppDataState>;
      const rawLogs = Array.isArray(parsed.verifiedLogs) ? parsed.verifiedLogs : [];
      const normalizedLogs: VerifiedDayLog[] = rawLogs.map((l) => ({
        ...(l as VerifiedDayLog),
        subject: (l as Partial<VerifiedDayLog>).subject || 'الرياضيات',
      }));

      return {
        tasks: Array.isArray(parsed.tasks) ? (parsed.tasks as StudyTask[]) : [],
        sessions: Array.isArray(parsed.sessions) ? (parsed.sessions as StudySession[]) : [],
        distractions: Array.isArray(parsed.distractions)
          ? (parsed.distractions as DistractionItem[])
          : [],
        verifiedLogs: normalizedLogs,
        commitments: Array.isArray(parsed.commitments)
          ? (parsed.commitments as StudyCommitment[])
          : [],
        aiSettings: parsed.aiSettings
          ? { ...DEFAULT_AI_SETTINGS, ...parsed.aiSettings }
          : DEFAULT_AI_SETTINGS,
        deepFocus: parsed.deepFocus
          ? { ...DEFAULT_DEEP_FOCUS, ...parsed.deepFocus }
          : DEFAULT_DEEP_FOCUS,
        theme: parsed.theme === 'light' ? 'light' : 'dark',
      };
    } catch {
      return createInitialState();
    }
  }

  save(state: AppDataState): void {
    try {
      window.localStorage.setItem(this.key, JSON.stringify(state));
    } catch (error) {
      console.warn('تعذر حفظ البيانات في localStorage:', error);
    }
  }

  clear(): void {
    window.localStorage.removeItem(this.key);
  }
}

export const storageRepo: StorageRepository = new LocalStorageRepository();

export function loadAISettings(): AISettings {
  return storageRepo.load().aiSettings;
}

export function saveThemePreference(theme: ThemeMode): void {
  const current = storageRepo.load();
  storageRepo.save({ ...current, theme });
}
