export type StandardSubject =
  | 'الرياضيات'
  | 'الفيزياء والكيمياء'
  | 'علوم الحياة والأرض'
  | 'الفرنسية'
  | 'التربية الإسلامية'
  | 'التاريخ والجغرافيا';

export const STANDARD_SUBJECTS: StandardSubject[] = [
  'الرياضيات',
  'الفيزياء والكيمياء',
  'علوم الحياة والأرض',
  'الفرنسية',
  'التربية الإسلامية',
  'التاريخ والجغرافيا',
];

export type MentalEffort = 'high' | 'medium' | 'low';

export interface StudyTask {
  id: string;
  title: string;
  subject: string;
  isCustomSubject: boolean;
  effort: MentalEffort;
  estimatedMinutes: number;
  spentMinutes: number;
  completed: boolean;
  inProgress: boolean;
  createdAt: string;
  completedAt?: string;
}

export interface StudySession {
  id: string;
  taskId?: string;
  taskTitle?: string;
  subject: string;
  plannedMinutes: number;
  completedMinutes: number;
  breakMinutesEarned: number;
  startedAt: string;
  endedAt: string;
  dateKey: string; // YYYY-MM-DD
}

export interface DistractionItem {
  id: string;
  text: string;
  createdAt: string;
  resolved: boolean;
}

export interface VerifiedDayLog {
  id: string;
  dateKey: string; // YYYY-MM-DD
  subject: string;
  taskId?: string;
  taskTitle?: string;
  explanation: string;
  imagePreviewDataUrl: string;
  imageFileName: string;
  verifiedAt: string;
  studyMinutesOnDay: number;
  aiFeedback: string;
  aiScore: number;
  aiMode: 'api' | 'mock';
}

export type AIProviderMode = 'mock' | 'server' | 'gemini' | 'openai';

export interface AISettings {
  provider: AIProviderMode;
  apiKey: string;
  model: string;
}

export type DeepFocusStage = 'studying' | 'awaiting_ai';

export interface DeepFocusState {
  active: boolean;
  taskId: string | null;
  stage: DeepFocusStage;
  startedAt: string | null;
  tabSwitchesDetected: number;
}

export type CommitmentKind = 'exam' | 'exercise' | 'homework' | 'revision';

export type DifficultyLevel = 1 | 2 | 3 | 4;

export interface StudyCommitment {
  id: string;
  title: string;
  kind: CommitmentKind;
  subject: string;
  dueDate: string; // YYYY-MM-DD
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  notes?: string;
  completed: boolean;
  createdAt: string;
}

export type ThemeMode = 'dark' | 'light';

export interface AppDataState {
  tasks: StudyTask[];
  sessions: StudySession[];
  distractions: DistractionItem[];
  verifiedLogs: VerifiedDayLog[];
  commitments: StudyCommitment[];
  aiSettings: AISettings;
  deepFocus: DeepFocusState;
  theme: ThemeMode;
}
