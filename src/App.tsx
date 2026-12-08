import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  CheckSquare,
  BarChart3,
  ShieldCheck,
  Lock,
  Flame,
  Sun,
  Moon,
  Compass,
  Headphones,
  CalendarClock,
} from 'lucide-react';
import {
  AISettings,
  AppDataState,
  MentalEffort,
  STANDARD_SUBJECTS,
  StudyCommitment,
  StudySession,
  StudyTask,
  ThemeMode,
  VerifiedDayLog,
} from './types/domain';
import { DEFAULT_DEEP_FOCUS, storageRepo } from './services/storage';
import { computeDashboardMetrics } from './utils/analytics';
import { formatDuration } from './utils/timeFormat';
import { AdaptiveTimerSection } from './components/AdaptiveTimerSection';
import { PureTimerSoundsSection } from './components/PureTimerSoundsSection';
import { CommitmentsSection } from './components/CommitmentsSection';
import { SmartTaskListSection } from './components/SmartTaskListSection';
import { AnalyticsDashboardSection } from './components/AnalyticsDashboardSection';
import { DailyActivityLogSection } from './components/DailyActivityLogSection';

type ActiveTab = 'timer' | 'pure_timer' | 'tasks' | 'commitments' | 'analytics' | 'log';

export const App: React.FC = () => {
  const [appState, setAppState] = useState<AppDataState>(() => storageRepo.load());
  const [activeTab, setActiveTab] = useState<ActiveTab>('timer');
  const [activeTaskId, setActiveTaskId] = useState<string | null>(() => {
    const loaded = storageRepo.load();
    return loaded.deepFocus.active ? loaded.deepFocus.taskId : null;
  });

  useEffect(() => {
    storageRepo.save(appState);
  }, [appState]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', appState.theme);
    document.documentElement.setAttribute('dir', 'rtl');
    document.documentElement.setAttribute('lang', 'ar');
  }, [appState.theme]);

  // Deep Focus Guard: keep user on timer tab, warn on tab close, count tab switches
  useEffect(() => {
    if (!appState.deepFocus.active) return;

    setActiveTab('timer');

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setAppState((prev) => {
          if (!prev.deepFocus.active) return prev;
          return {
            ...prev,
            deepFocus: {
              ...prev.deepFocus,
              tabSwitchesDetected: prev.deepFocus.tabSwitchesDetected + 1,
            },
          };
        });
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [appState.deepFocus.active]);

  const metrics = useMemo(
    () => computeDashboardMetrics(appState.tasks, appState.sessions, appState.verifiedLogs),
    [appState.tasks, appState.sessions, appState.verifiedLogs]
  );

  const toggleTheme = () => {
    setAppState((prev) => ({
      ...prev,
      theme: (prev.theme === 'dark' ? 'light' : 'dark') as ThemeMode,
    }));
  };

  // --- Task Handlers ---
  const handleAddTask = (payload: {
    title: string;
    subject: string;
    isCustomSubject: boolean;
    effort: MentalEffort;
    estimatedMinutes: number;
  }) => {
    const newTask: StudyTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: payload.title,
      subject: payload.subject,
      isCustomSubject: payload.isCustomSubject,
      effort: payload.effort,
      estimatedMinutes: payload.estimatedMinutes,
      spentMinutes: 0,
      completed: false,
      inProgress: false,
      createdAt: new Date().toISOString(),
    };

    setAppState((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
    }));
  };

  const handleUpdateTask = (
    id: string,
    payload: {
      title: string;
      subject: string;
      isCustomSubject: boolean;
      effort: MentalEffort;
      estimatedMinutes: number;
    }
  ) => {
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...payload } : t)),
    }));
  };

  const handleToggleTaskComplete = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const nextCompleted = !t.completed;
        return {
          ...t,
          completed: nextCompleted,
          inProgress: nextCompleted ? false : t.inProgress,
          completedAt: nextCompleted ? new Date().toISOString() : undefined,
        };
      }),
    }));
    if (activeTaskId === id) {
      setActiveTaskId(null);
    }
  };

  const handleDeleteTask = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
    if (activeTaskId === id) {
      setActiveTaskId(null);
    }
  };

  const handleLinkTaskToTimer = (id: string | null) => {
    if (appState.deepFocus.active) return;
    setActiveTaskId(id);
    if (id) {
      setAppState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, inProgress: true } : t)),
      }));
      setActiveTab('timer');
    }
  };

  // --- Session Completion ---
  const handleCompleteSession = (
    sessionPayload: Omit<StudySession, 'id'>,
    markLinkedTaskDone: boolean
  ) => {
    const newSession: StudySession = {
      ...sessionPayload,
      id: `sess-${Date.now()}`,
    };

    setAppState((prev) => ({
      ...prev,
      sessions: [newSession, ...prev.sessions],
      tasks: prev.tasks.map((t) => {
        if (t.id !== sessionPayload.taskId) return t;
        const nextSpent = t.spentMinutes + sessionPayload.completedMinutes;
        return {
          ...t,
          spentMinutes: nextSpent,
          inProgress: !markLinkedTaskDone,
          completed: markLinkedTaskDone ? true : t.completed,
          completedAt: markLinkedTaskDone ? new Date().toISOString() : t.completedAt,
        };
      }),
    }));

    if (markLinkedTaskDone && sessionPayload.taskId === activeTaskId && !appState.deepFocus.active) {
      setActiveTaskId(null);
    }
  };

  // --- Distraction Parking Lot ---
  const handleAddDistraction = (text: string) => {
    setAppState((prev) => ({
      ...prev,
      distractions: [
        {
          id: `dist-${Date.now()}`,
          text,
          createdAt: new Date().toISOString(),
          resolved: false,
        },
        ...prev.distractions,
      ],
    }));
  };

  const handleToggleDistraction = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      distractions: prev.distractions.map((d) =>
        d.id === id ? { ...d, resolved: !d.resolved } : d
      ),
    }));
  };

  const handleDeleteDistraction = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      distractions: prev.distractions.filter((d) => d.id !== id),
    }));
  };

  const handleConvertDistractionToTask = (id: string, text: string) => {
    if (appState.deepFocus.active) return;
    handleAddTask({
      title: text,
      subject: STANDARD_SUBJECTS[0],
      isCustomSubject: false,
      effort: 'medium',
      estimatedMinutes: 30,
    });
    handleDeleteDistraction(id);
  };

  // --- Deep Focus Mode Lifecycle ---
  const handleStartDeepFocus = (taskId: string) => {
    setActiveTaskId(taskId);
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, inProgress: true } : t)),
      deepFocus: {
        active: true,
        taskId,
        stage: 'studying',
        startedAt: new Date().toISOString(),
        tabSwitchesDetected: 0,
      },
    }));
  };

  const handleEnterDeepFocusGate = () => {
    setAppState((prev) => ({
      ...prev,
      deepFocus: {
        ...prev.deepFocus,
        stage: 'awaiting_ai',
      },
    }));
  };

  const handleBackToDeepFocusStudy = () => {
    setAppState((prev) => ({
      ...prev,
      deepFocus: {
        ...prev.deepFocus,
        stage: 'studying',
      },
    }));
  };

  const handleUnlockDeepFocusWithVerifiedLog = (log: VerifiedDayLog, taskId: string) => {
    setAppState((prev) => ({
      ...prev,
      verifiedLogs: [log, ...prev.verifiedLogs],
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              completed: true,
              inProgress: false,
              completedAt: new Date().toISOString(),
            }
          : t
      ),
      deepFocus: DEFAULT_DEEP_FOCUS,
    }));
    setActiveTaskId(null);
  };

  // --- Commitments (Exams & Exercises) ---
  const handleAddCommitment = (
    payload: Omit<StudyCommitment, 'id' | 'completed' | 'createdAt'>
  ) => {
    const item: StudyCommitment = {
      ...payload,
      id: `commit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    setAppState((prev) => ({
      ...prev,
      commitments: [item, ...prev.commitments],
    }));
  };

  const handleUpdateCommitment = (
    id: string,
    payload: Omit<StudyCommitment, 'id' | 'completed' | 'createdAt'>
  ) => {
    setAppState((prev) => ({
      ...prev,
      commitments: prev.commitments.map((c) => (c.id === id ? { ...c, ...payload } : c)),
    }));
  };

  const handleToggleCommitment = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      commitments: prev.commitments.map((c) =>
        c.id === id ? { ...c, completed: !c.completed } : c
      ),
    }));
  };

  const handleDeleteCommitment = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      commitments: prev.commitments.filter((c) => c.id !== id),
    }));
  };

  const handleSendCommitmentToTimerTask = (commitment: StudyCommitment) => {
    const newTaskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const effort: MentalEffort =
      commitment.difficulty >= 3 ? 'high' : commitment.difficulty === 2 ? 'medium' : 'low';
    const newTask: StudyTask = {
      id: newTaskId,
      title: commitment.title,
      subject: commitment.subject,
      isCustomSubject: !STANDARD_SUBJECTS.includes(
        commitment.subject as (typeof STANDARD_SUBJECTS)[number]
      ),
      effort,
      estimatedMinutes: commitment.estimatedMinutes,
      spentMinutes: 0,
      completed: false,
      inProgress: true,
      createdAt: new Date().toISOString(),
    };

    setAppState((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
    }));
    setActiveTaskId(newTaskId);
    setActiveTab('timer');
  };

  // --- AI Verification & Settings ---
  const handleUpdateAISettings = (aiSettings: AISettings) => {
    setAppState((prev) => ({ ...prev, aiSettings }));
  };

  const handleSaveVerifiedLog = (log: VerifiedDayLog) => {
    // Allow multiple verified logs per day across subjects/tasks
    setAppState((prev) => ({
      ...prev,
      verifiedLogs: [log, ...prev.verifiedLogs],
    }));
  };

  const isLockedInDeepFocus = appState.deepFocus.active;

  return (
    <div className={`app-shell ${isLockedInDeepFocus ? 'is-deep-focus' : ''}`}>
      <header className="top-header">
        <div className="header-inner">
          <div className="brand-block">
            <div className="brand-logo" aria-hidden="true">
              <Compass size={24} />
            </div>
            <div>
              <h1>مسار التركيز | 1 باك علوم رياضية</h1>
              <p>بيئة مراجعة هادئة وموثقة للتغلب على التشتت الدراسي</p>
            </div>
          </div>

          <div className="header-status-group">
            <div className="header-pill" title="إجمالي المراجعة اليوم">
              <Clock size={15} />
              <span>اليوم: {formatDuration(metrics.todayMinutes)}</span>
            </div>

            <button
              type="button"
              disabled={isLockedInDeepFocus}
              className={`header-pill streak-pill ${metrics.isTodayVerified ? 'is-verified' : 'is-locked'}`}
              onClick={() => !isLockedInDeepFocus && setActiveTab('log')}
              title="سلسلة الالتزام اليومي الموثقة بالذكاء الاصطناعي"
            >
              <Flame size={15} />
              <span>السلسلة: {metrics.streakDays}</span>
              {metrics.isTodayVerified ? <ShieldCheck size={14} /> : <Lock size={14} />}
            </button>

            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={
                appState.theme === 'dark'
                  ? 'التبديل إلى الوضع النهاري الهادئ'
                  : 'التبديل إلى الوضع الليلي الهادئ'
              }
              title={appState.theme === 'dark' ? 'الوضع النهاري الهادئ' : 'الوضع الليلي الهادئ'}
            >
              {appState.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>

        <nav className="main-nav" aria-label="الأقسام الرئيسية">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'timer' ? 'active' : ''}`}
            onClick={() => setActiveTab('timer')}
          >
            <Clock size={17} />
            <span>المؤقت والراحة العلمية</span>
          </button>
          <button
            type="button"
            disabled={isLockedInDeepFocus}
            className={`nav-tab ${activeTab === 'pure_timer' ? 'active' : ''} ${isLockedInDeepFocus ? 'is-locked-tab' : ''}`}
            onClick={() => !isLockedInDeepFocus && setActiveTab('pure_timer')}
          >
            {isLockedInDeepFocus ? <Lock size={15} /> : <Headphones size={17} />}
            <span>المؤقت الصافي والأصوات</span>
          </button>
          <button
            type="button"
            disabled={isLockedInDeepFocus}
            className={`nav-tab ${activeTab === 'commitments' ? 'active' : ''} ${isLockedInDeepFocus ? 'is-locked-tab' : ''}`}
            onClick={() => !isLockedInDeepFocus && setActiveTab('commitments')}
          >
            {isLockedInDeepFocus ? <Lock size={15} /> : <CalendarClock size={17} />}
            <span>ما يجب فعله وما يتبعني</span>
            <span className="nav-badge">
              {appState.commitments.filter((c) => !c.completed).length}
            </span>
          </button>
          <button
            type="button"
            disabled={isLockedInDeepFocus}
            className={`nav-tab ${activeTab === 'tasks' ? 'active' : ''} ${isLockedInDeepFocus ? 'is-locked-tab' : ''}`}
            onClick={() => !isLockedInDeepFocus && setActiveTab('tasks')}
          >
            {isLockedInDeepFocus ? <Lock size={15} /> : <CheckSquare size={17} />}
            <span>قائمة المهمات الذكية</span>
            <span className="nav-badge">{appState.tasks.filter((t) => !t.completed).length}</span>
          </button>
          <button
            type="button"
            disabled={isLockedInDeepFocus}
            className={`nav-tab ${activeTab === 'analytics' ? 'active' : ''} ${isLockedInDeepFocus ? 'is-locked-tab' : ''}`}
            onClick={() => !isLockedInDeepFocus && setActiveTab('analytics')}
          >
            {isLockedInDeepFocus ? <Lock size={15} /> : <BarChart3 size={17} />}
            <span>الإحصائيات والتقدم</span>
          </button>
          <button
            type="button"
            disabled={isLockedInDeepFocus}
            className={`nav-tab ${activeTab === 'log' ? 'active' : ''} ${isLockedInDeepFocus ? 'is-locked-tab' : ''}`}
            onClick={() => !isLockedInDeepFocus && setActiveTab('log')}
          >
            {isLockedInDeepFocus ? (
              <Lock size={15} />
            ) : metrics.isTodayVerified ? (
              <ShieldCheck size={17} />
            ) : (
              <Lock size={17} />
            )}
            <span>سجل النشاط الموثق</span>
            <span className={`nav-status-dot ${metrics.isTodayVerified ? 'ok' : 'locked'}`} />
          </button>
        </nav>
      </header>

      <main className="main-content">
        {(activeTab === 'timer' || isLockedInDeepFocus) && (
          <AdaptiveTimerSection
            tasks={appState.tasks}
            activeTaskId={activeTaskId}
            onSelectActiveTask={handleLinkTaskToTimer}
            onCompleteSession={handleCompleteSession}
            distractions={appState.distractions}
            onAddDistraction={handleAddDistraction}
            onToggleDistraction={handleToggleDistraction}
            onDeleteDistraction={handleDeleteDistraction}
            onConvertDistractionToTask={handleConvertDistractionToTask}
            deepFocus={appState.deepFocus}
            onStartDeepFocus={handleStartDeepFocus}
            onEnterDeepFocusGate={handleEnterDeepFocusGate}
            onBackToDeepFocusStudy={handleBackToDeepFocusStudy}
            onUnlockDeepFocusWithVerifiedLog={handleUnlockDeepFocusWithVerifiedLog}
            aiSettings={appState.aiSettings}
            todayMinutes={metrics.todayMinutes}
          />
        )}

        {!isLockedInDeepFocus && activeTab === 'pure_timer' && (
          <PureTimerSoundsSection onCompleteSession={handleCompleteSession} />
        )}

        {!isLockedInDeepFocus && activeTab === 'commitments' && (
          <CommitmentsSection
            commitments={appState.commitments}
            onAddCommitment={handleAddCommitment}
            onUpdateCommitment={handleUpdateCommitment}
            onToggleCommitment={handleToggleCommitment}
            onDeleteCommitment={handleDeleteCommitment}
            onSendToTimerTask={handleSendCommitmentToTimerTask}
          />
        )}

        {!isLockedInDeepFocus && activeTab === 'tasks' && (
          <SmartTaskListSection
            tasks={appState.tasks}
            activeTaskId={activeTaskId}
            onAddTask={handleAddTask}
            onUpdateTask={handleUpdateTask}
            onToggleTaskComplete={handleToggleTaskComplete}
            onDeleteTask={handleDeleteTask}
            onLinkTaskToTimer={handleLinkTaskToTimer}
          />
        )}

        {!isLockedInDeepFocus && activeTab === 'analytics' && (
          <AnalyticsDashboardSection
            tasks={appState.tasks}
            sessions={appState.sessions}
            verifiedLogs={appState.verifiedLogs}
            onGoToVerification={() => setActiveTab('log')}
          />
        )}

        {!isLockedInDeepFocus && activeTab === 'log' && (
          <DailyActivityLogSection
            verifiedLogs={appState.verifiedLogs}
            sessions={appState.sessions}
            tasks={appState.tasks}
            aiSettings={appState.aiSettings}
            onUpdateAISettings={handleUpdateAISettings}
            onSaveVerifiedLog={handleSaveVerifiedLog}
          />
        )}
      </main>
    </div>
  );
};

export default App;
