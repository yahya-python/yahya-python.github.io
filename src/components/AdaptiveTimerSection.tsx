import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Brain,
  Coffee,
  Sparkles,
  Plus,
  Trash2,
  ArrowUpLeft,
  Check,
  Clock,
  Link2,
  AlertCircle,
  Volume2,
  VolumeX,
  BellRing,
  Shield,
  Lock,
  ChevronDown,
  ChevronUp,
  Maximize2,
  CloudRain,
  Wind,
  Waves,
  Trees,
  Flame,
  Radio,
} from 'lucide-react';
import {
  AISettings,
  DeepFocusState,
  DistractionItem,
  StudySession,
  StudyTask,
  VerifiedDayLog,
} from '../types/domain';
import { formatCountdown, formatDuration, formatArabicTime, getLocalDateKey } from '../utils/timeFormat';
import {
  calculateScientificPlan,
  clampStudyDuration,
  QUICK_STUDY_PRESETS,
} from '../utils/ultradian';
import { AMBIENT_SOUNDS, AmbientSoundId, soundEngine } from '../utils/soundEngine';
import { DeepFocusVerificationGate } from './DeepFocusVerificationGate';

interface AdaptiveTimerSectionProps {
  tasks: StudyTask[];
  activeTaskId: string | null;
  onSelectActiveTask: (taskId: string | null) => void;
  onCompleteSession: (
    session: Omit<StudySession, 'id'>,
    markLinkedTaskDone: boolean
  ) => void;
  distractions: DistractionItem[];
  onAddDistraction: (text: string) => void;
  onToggleDistraction: (id: string) => void;
  onDeleteDistraction: (id: string) => void;
  onConvertDistractionToTask: (id: string, text: string) => void;
  deepFocus: DeepFocusState;
  onStartDeepFocus: (taskId: string) => void;
  onEnterDeepFocusGate: () => void;
  onBackToDeepFocusStudy: () => void;
  onUnlockDeepFocusWithVerifiedLog: (log: VerifiedDayLog, taskId: string) => void;
  aiSettings: AISettings;
  todayMinutes: number;
}

type TimerRunStatus = 'idle' | 'running' | 'paused';

const SOUND_ICONS: Record<Exclude<AmbientSoundId, 'none'>, React.ReactNode> = {
  rain: <CloudRain size={17} />,
  wind: <Wind size={17} />,
  ocean: <Waves size={17} />,
  stream: <Trees size={17} />,
  fireplace: <Flame size={17} />,
  brown_noise: <Radio size={17} />,
};

export const AdaptiveTimerSection: React.FC<AdaptiveTimerSectionProps> = ({
  tasks,
  activeTaskId,
  onSelectActiveTask,
  onCompleteSession,
  distractions,
  onAddDistraction,
  onToggleDistraction,
  onDeleteDistraction,
  onConvertDistractionToTask,
  deepFocus,
  onStartDeepFocus,
  onEnterDeepFocusGate,
  onBackToDeepFocusStudy,
  onUnlockDeepFocusWithVerifiedLog,
  aiSettings,
  todayMinutes,
}) => {
  const [hoursInput, setHoursInput] = useState<number>(1);
  const [minutesInput, setMinutesInput] = useState<number>(30);
  const [plannedMinutes, setPlannedMinutes] = useState<number>(90);
  const [validationNotice, setValidationNotice] = useState<string | null>(null);

  const [runStatus, setRunStatus] = useState<TimerRunStatus>('idle');
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(90 * 60);
  const [accumulatedFocusSeconds, setAccumulatedFocusSeconds] = useState<number>(0);
  const [sessionStartIso, setSessionStartIso] = useState<string | null>(null);
  const [markTaskDoneOnFinish, setMarkTaskDoneOnFinish] = useState<boolean>(false);
  const [lastLoggedBanner, setLastLoggedBanner] = useState<string | null>(null);

  // Soundscape & Strong Alert State
  const [selectedSound, setSelectedSound] = useState<AmbientSoundId>('none');
  const [soundVolume, setSoundVolume] = useState<number>(0.45);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(true);
  const [phaseAlertBanner, setPhaseAlertBanner] = useState<{
    kind: 'focus_end' | 'break_end' | 'session_complete';
    message: string;
  } | null>(null);

  // Schedule accordion & Deep Focus prompt
  const [scheduleExpanded, setScheduleExpanded] = useState<boolean>(false);
  const [deepFocusNotice, setDeepFocusNotice] = useState<string | null>(null);
  const [distractionInput, setDistractionInput] = useState<string>('');

  const plan = useMemo(() => calculateScientificPlan(plannedMinutes), [plannedMinutes]);
  const activeStep = plan.cycles[currentStepIndex] ?? plan.cycles[0];
  const uncompletedTasks = useMemo(() => tasks.filter((t) => !t.completed), [tasks]);

  const effectiveTaskId = deepFocus.active ? deepFocus.taskId : activeTaskId;
  const linkedTask = useMemo(
    () => tasks.find((t) => t.id === effectiveTaskId) ?? null,
    [tasks, effectiveTaskId]
  );

  // Cleanup sound on unmount
  useEffect(() => {
    return () => {
      soundEngine.stopAmbient();
      soundEngine.stopAlert();
    };
  }, []);

  // Sync remainingSeconds when plan changes in idle state
  useEffect(() => {
    if (runStatus === 'idle' && plan.cycles[0]) {
      setCurrentStepIndex(0);
      setRemainingSeconds(plan.cycles[0].durationMinutes * 60);
    }
  }, [plan, runStatus]);

  // Auto-expand short cycle lists, keep long ones collapsed cleanly
  useEffect(() => {
    setScheduleExpanded(plan.cycles.length <= 4);
  }, [plan.cycles.length]);

  const planRef = useRef(plan);
  planRef.current = plan;
  const stepIndexRef = useRef(currentStepIndex);
  stepIndexRef.current = currentStepIndex;
  const focusSecondsRef = useRef(accumulatedFocusSeconds);
  focusSecondsRef.current = accumulatedFocusSeconds;
  const alertsEnabledRef = useRef(alertsEnabled);
  alertsEnabledRef.current = alertsEnabled;

  const triggerPhaseNotification = (kind: 'focus_end' | 'break_end' | 'session_complete', message: string) => {
    setPhaseAlertBanner({ kind, message });
    if (alertsEnabledRef.current) {
      soundEngine.playStrongAlert(kind === 'break_end' ? 'break_end' : 'focus_end');
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification('مسار التركيز | تنبيه مرحلة', { body: message });
      } catch {
        // Ignore if notification blocked
      }
    }
  };

  const finalizeAndRecordSession = (explicitFocusSeconds?: number) => {
    const totalFocusedSeconds = explicitFocusSeconds ?? focusSecondsRef.current;
    const completedMinutes = Math.max(1, Math.round(totalFocusedSeconds / 60));

    if (totalFocusedSeconds >= 30) {
      const subject = linkedTask?.subject || 'مراجعة حرة';
      const nowIso = new Date().toISOString();
      onCompleteSession(
        {
          taskId: linkedTask?.id,
          taskTitle: linkedTask?.title,
          subject,
          plannedMinutes,
          completedMinutes,
          breakMinutesEarned: plan.totalBreakMinutes,
          startedAt: sessionStartIso ?? nowIso,
          endedAt: nowIso,
          dateKey: getLocalDateKey(),
        },
        Boolean(linkedTask && markTaskDoneOnFinish && !deepFocus.active)
      );
      setLastLoggedBanner(
        `تم تسجيل ${formatDuration(completedMinutes)} في «${subject}». تذكّر: يظل سجل النشاط اليومي مقفلاً حتى توثقه بالشرح والصورة عبر الذكاء الاصطناعي.`
      );
    }

    setRunStatus('idle');
    setCurrentStepIndex(0);
    setAccumulatedFocusSeconds(0);
    setSessionStartIso(null);
    setRemainingSeconds((planRef.current.cycles[0]?.durationMinutes ?? plannedMinutes) * 60);
  };

  useEffect(() => {
    if (runStatus !== 'running') return;

    const timerId = window.setInterval(() => {
      const step = planRef.current.cycles[stepIndexRef.current];
      if (!step) return;

      if (step.type === 'focus') {
        setAccumulatedFocusSeconds((prev) => prev + 1);
      }

      setRemainingSeconds((prev) => {
        if (prev > 1) {
          return prev - 1;
        }

        const nextIndex = stepIndexRef.current + 1;
        if (nextIndex < planRef.current.cycles.length) {
          const nextStep = planRef.current.cycles[nextIndex];
          setCurrentStepIndex(nextIndex);
          if (step.type === 'focus') {
            triggerPhaseNotification(
              'focus_end',
              `انتهت ${step.label}! ابدأ الآن: ${nextStep.label} (${formatDuration(nextStep.durationMinutes)}).`
            );
          } else {
            triggerPhaseNotification(
              'break_end',
              `انتهت ${step.label}! حان وقت العودة إلى التركيز: ${nextStep.label} (${formatDuration(nextStep.durationMinutes)}).`
            );
          }
          return nextStep.durationMinutes * 60;
        }

        const finalFocus =
          step.type === 'focus' ? focusSecondsRef.current + 1 : focusSecondsRef.current;
        triggerPhaseNotification(
          step.type === 'focus' ? 'focus_end' : 'break_end',
          'اكتمل جدول الجلسة والراحة العلمية بالكامل! أحسنت الالتزام.'
        );
        window.setTimeout(() => finalizeAndRecordSession(finalFocus), 60);
        return 0;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runStatus]);

  const applyDuration = (rawH: number, rawM: number) => {
    const clamped = clampStudyDuration(rawH, rawM);
    setHoursInput(clamped.hours);
    setMinutesInput(clamped.minutes);
    setPlannedMinutes(clamped.totalMinutes);
    setValidationNotice(clamped.wasClamped ? clamped.notice ?? null : null);
  };

  const handleHoursChange = (val: string) => {
    const num = val === '' ? 0 : Number(val);
    if (Number.isNaN(num)) return;
    const boundedH = Math.max(0, Math.min(24, Math.floor(num)));
    const boundedM = boundedH === 24 ? 0 : minutesInput;
    setHoursInput(boundedH);
    setMinutesInput(boundedM);
    if (boundedH * 60 + boundedM >= 15) {
      setPlannedMinutes(boundedH * 60 + boundedM);
      setValidationNotice(null);
    }
  };

  const handleMinutesChange = (val: string) => {
    const num = val === '' ? 0 : Number(val);
    if (Number.isNaN(num)) return;
    const boundedM = hoursInput === 24 ? 0 : Math.max(0, Math.min(59, Math.floor(num)));
    setMinutesInput(boundedM);
    if (hoursInput * 60 + boundedM >= 15 && hoursInput * 60 + boundedM <= 1440) {
      setPlannedMinutes(hoursInput * 60 + boundedM);
      setValidationNotice(null);
    }
  };

  const handlePresetClick = (presetMinutes: number) => {
    if (runStatus !== 'idle') return;
    applyDuration(Math.floor(presetMinutes / 60), presetMinutes % 60);
  };

  const handleStart = () => {
    soundEngine.unlock();
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => {});
    }

    const clamped = clampStudyDuration(hoursInput, minutesInput);
    setHoursInput(clamped.hours);
    setMinutesInput(clamped.minutes);
    setPlannedMinutes(clamped.totalMinutes);
    setValidationNotice(clamped.wasClamped ? clamped.notice ?? null : null);

    setLastLoggedBanner(null);
    setPhaseAlertBanner(null);
    if (runStatus === 'idle') {
      const firstPlan = calculateScientificPlan(clamped.totalMinutes);
      setCurrentStepIndex(0);
      setRemainingSeconds((firstPlan.cycles[0]?.durationMinutes ?? clamped.totalMinutes) * 60);
      setAccumulatedFocusSeconds(0);
      setSessionStartIso(new Date().toISOString());
    }
    setRunStatus('running');
  };

  const handleSkipCurrentPhase = () => {
    soundEngine.stopAlert();
    setPhaseAlertBanner(null);
    const nextIndex = currentStepIndex + 1;
    if (nextIndex < plan.cycles.length) {
      setCurrentStepIndex(nextIndex);
      setRemainingSeconds(plan.cycles[nextIndex].durationMinutes * 60);
    } else {
      finalizeAndRecordSession();
    }
  };

  const handleResetIdle = () => {
    soundEngine.stopAlert();
    setPhaseAlertBanner(null);
    setRunStatus('idle');
    setCurrentStepIndex(0);
    setAccumulatedFocusSeconds(0);
    setSessionStartIso(null);
    setRemainingSeconds((plan.cycles[0]?.durationMinutes ?? plannedMinutes) * 60);
  };

  const handleToggleSound = (soundId: Exclude<AmbientSoundId, 'none'>) => {
    soundEngine.unlock();
    if (selectedSound === soundId) {
      soundEngine.stopAmbient();
      setSelectedSound('none');
    } else {
      soundEngine.setVolume(soundVolume);
      soundEngine.playAmbient(soundId);
      setSelectedSound(soundId);
    }
  };

  const handleVolumeChange = (val: number) => {
    setSoundVolume(val);
    soundEngine.setVolume(val);
  };

  const handleActivateDeepFocus = () => {
    if (!linkedTask) {
      setDeepFocusNotice('اختر مهمة من القائمة أعلاه أولاً لتفعيل وضع التركيز العميق عليها.');
      return;
    }
    setDeepFocusNotice(null);
    soundEngine.unlock();
    // Match timer duration to task estimate if idle and user hasn't started
    if (runStatus === 'idle' && linkedTask.estimatedMinutes >= 15) {
      applyDuration(
        Math.floor(linkedTask.estimatedMinutes / 60),
        linkedTask.estimatedMinutes % 60
      );
    }
    try {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      // Ignore if fullscreen blocked
    }
    onStartDeepFocus(linkedTask.id);
    if (runStatus === 'idle') {
      setTimeout(() => handleStart(), 50);
    }
  };

  const handleFinishDeepFocusTask = () => {
    if (accumulatedFocusSeconds >= 30) {
      finalizeAndRecordSession();
    } else {
      setRunStatus('paused');
    }
    onEnterDeepFocusGate();
  };

  const handleDistractionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = distractionInput.trim();
    if (!trimmed) return;
    onAddDistraction(trimmed);
    setDistractionInput('');
  };

  // If Deep Focus is in AI Verification Gate stage, show the locked gate directly!
  if (deepFocus.active && deepFocus.stage === 'awaiting_ai' && linkedTask) {
    const loggedMins = Math.max(
      todayMinutes,
      Math.round(accumulatedFocusSeconds / 60),
      1
    );
    return (
      <section className="deep-focus-container" aria-label="بوابة التحقق للتركيز العميق">
        <DeepFocusVerificationGate
          lockedTask={linkedTask}
          elapsedMinutes={loggedMins}
          aiSettings={aiSettings}
          tabSwitchesDetected={deepFocus.tabSwitchesDetected}
          onBackToStudying={onBackToDeepFocusStudy}
          onVerifiedUnlock={(log, taskId) => {
            if (document.fullscreenElement) {
              void document.exitFullscreen?.().catch(() => {});
            }
            onUnlockDeepFocusWithVerifiedLog(log, taskId);
          }}
        />
      </section>
    );
  }

  const activeStepTotalSeconds = (activeStep?.durationMinutes ?? plannedMinutes) * 60;
  const progressFraction =
    activeStepTotalSeconds > 0
      ? Math.min(1, Math.max(0, (activeStepTotalSeconds - remainingSeconds) / activeStepTotalSeconds))
      : 0;
  const ringRadius = 104;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progressFraction);

  const isBreakPhase = activeStep?.type !== 'focus';
  const focusSteps = plan.cycles.filter((c) => c.type === 'focus');

  return (
    <section className="timer-studio-grid" aria-label="استوديو المؤقت والراحة العلمية">
      {/* Main Spacious Focus Studio Card */}
      <div className={`card timer-hero-card ${isBreakPhase ? 'is-break-theme' : 'is-focus-theme'}`}>
        {/* Deep Focus Active Banner */}
        {deepFocus.active && linkedTask && (
          <div className="deep-focus-active-bar">
            <div className="deep-focus-bar-info">
              <Shield size={18} />
              <div>
                <strong>وضع التركيز العميق مُفعَّل — النوافذ الأخرى مقفلة</strong>
                <span>
                  المهمة: {linkedTask.title} ({linkedTask.subject})
                  {deepFocus.tabSwitchesDetected > 0
                    ? ` • مغادرات مرصودة: ${deepFocus.tabSwitchesDetected}`
                    : ''}
                </span>
              </div>
            </div>
            <div className="deep-focus-bar-actions">
              {!document.fullscreenElement && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})}
                  title="تفعيل ملء الشاشة"
                >
                  <Maximize2 size={14} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-emerald btn-sm"
                onClick={handleFinishDeepFocusTask}
              >
                <CheckCircle2 size={15} />
                أنهيت المهمة — التحقق وفك القفل
              </button>
            </div>
          </div>
        )}

        {/* Phase Header */}
        <div className="hero-top-bar">
          <div className="hero-title-group">
            <span className={`phase-pill ${isBreakPhase ? 'phase-break' : 'phase-focus'}`}>
              {isBreakPhase ? <Coffee size={15} /> : <Brain size={15} />}
              {activeStep?.label ?? 'جلسة تركيز'}
            </span>
            <span className="cycle-counter-pill">
              المرحلة {currentStepIndex + 1} من {plan.cycles.length}
            </span>
          </div>

          {!deepFocus.active && (
            <button
              type="button"
              className="btn btn-deep-focus btn-sm"
              onClick={handleActivateDeepFocus}
              title="يقفل التنقل إلى أي نافذة أخرى حتى تنهي المهمة ويتحقق الذكاء الاصطناعي منها"
            >
              <Lock size={14} />
              تفعيل التركيز العميق
            </button>
          )}
        </div>

        {deepFocusNotice && (
          <div className="inline-notice" role="status">
            <AlertCircle size={16} />
            <span>{deepFocusNotice}</span>
          </div>
        )}

        {/* Strong Phase Transition Alert Banner */}
        {phaseAlertBanner && (
          <div className="phase-alert-banner" role="alert">
            <div className="phase-alert-content">
              <BellRing size={20} className="pulse-icon" />
              <span>{phaseAlertBanner.message}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                soundEngine.stopAlert();
                setPhaseAlertBanner(null);
              }}
            >
              إيقاف التنبيه
            </button>
          </div>
        )}

        {/* Luminous Countdown Ring */}
        <div className="hero-countdown-stage">
          <div className={`ring-wrapper hero-ring ${runStatus === 'running' ? 'is-pulsing' : ''}`}>
            <svg className="progress-ring" width="244" height="244" viewBox="0 0 244 244">
              <defs>
                <linearGradient id="focusRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
                <linearGradient id="breakRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#34d399" />
                </linearGradient>
              </defs>
              <circle className="ring-track" cx="122" cy="122" r={ringRadius} />
              <circle
                className={`ring-fill ${isBreakPhase ? 'is-break' : ''}`}
                cx="122"
                cy="122"
                r={ringRadius}
                stroke={isBreakPhase ? 'url(#breakRingGrad)' : 'url(#focusRingGrad)'}
                strokeDasharray={ringCircumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <div className="ring-center">
              <span className="countdown-digits hero-digits" dir="ltr">
                {formatCountdown(remainingSeconds)}
              </span>
              <span className="countdown-meta">
                {activeStep ? formatDuration(activeStep.durationMinutes) : ''}
              </span>
              {linkedTask && (
                <span className="ring-task-chip" title={linkedTask.title}>
                  {linkedTask.subject}: {linkedTask.title}
                </span>
              )}
              {accumulatedFocusSeconds > 0 && (
                <span className="focus-logged-chip">
                  المنجز: {formatDuration(Math.max(1, Math.floor(accumulatedFocusSeconds / 60)))}
                </span>
              )}
            </div>
          </div>

          <div className="timer-actions">
            {runStatus === 'idle' && (
              <button type="button" className="btn btn-primary btn-lg" onClick={handleStart}>
                <Play size={18} />
                بدء الجلسة
              </button>
            )}

            {runStatus === 'running' && (
              <button
                type="button"
                className="btn btn-secondary btn-lg"
                onClick={() => setRunStatus('paused')}
              >
                <Pause size={18} />
                إيقاف مؤقت
              </button>
            )}

            {runStatus === 'paused' && (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => setRunStatus('running')}
              >
                <Play size={18} />
                استئناف
              </button>
            )}

            {runStatus !== 'idle' && (
              <>
                <button
                  type="button"
                  className="btn btn-emerald"
                  onClick={() => finalizeAndRecordSession()}
                >
                  <CheckCircle2 size={18} />
                  إنهاء وتسجيل
                </button>
                {plan.cycles.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={handleSkipCurrentPhase}
                  >
                    تخطي للمرحلة التالية
                  </button>
                )}
                {!deepFocus.active && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={handleResetIdle}
                    title="إعادة ضبط دون تسجيل"
                  >
                    <RotateCcw size={16} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Clean Duration Setup (Spacious when idle, compact bar when active) */}
        {runStatus === 'idle' && !deepFocus.active ? (
          <div className="duration-setup-panel">
            <div className="duration-inputs-row">
              <div className="number-field">
                <label htmlFor="study-hours">الساعات (0 - 24)</label>
                <input
                  id="study-hours"
                  type="number"
                  min={0}
                  max={24}
                  value={hoursInput}
                  onChange={(e) => handleHoursChange(e.target.value)}
                  onBlur={() => applyDuration(hoursInput, minutesInput)}
                />
              </div>
              <span className="time-separator" aria-hidden="true">
                :
              </span>
              <div className="number-field">
                <label htmlFor="study-minutes">الدقائق (0 - 59)</label>
                <input
                  id="study-minutes"
                  type="number"
                  min={0}
                  max={59}
                  value={minutesInput}
                  disabled={hoursInput === 24}
                  onChange={(e) => handleMinutesChange(e.target.value)}
                  onBlur={() => applyDuration(hoursInput, minutesInput)}
                />
              </div>
              <div className="duration-badge-box">
                <span className="muted-label">إجمالي المدة</span>
                <strong className="formatted-duration-value">{formatDuration(plannedMinutes)}</strong>
              </div>
            </div>

            {validationNotice && (
              <div className="inline-notice" role="status">
                <AlertCircle size={16} />
                <span>{validationNotice}</span>
              </div>
            )}

            <div className="presets-row" aria-label="اختيارات سريعة">
              {QUICK_STUDY_PRESETS.map((preset) => (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => handlePresetClick(preset.minutes)}
                  className={`preset-btn ${plannedMinutes === preset.minutes ? 'active' : ''}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="task-link-bar compact">
              <label htmlFor="linked-task-select" className="task-link-label">
                <Link2 size={16} />
                ربط بمهمة:
              </label>
              <select
                id="linked-task-select"
                value={activeTaskId ?? ''}
                onChange={(e) => {
                  onSelectActiveTask(e.target.value || null);
                  setDeepFocusNotice(null);
                }}
              >
                <option value="">مراجعة حرة (بدون مهمة محددة)</option>
                {uncompletedTasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title} — {task.subject} ({formatDuration(task.estimatedMinutes)})
                  </option>
                ))}
              </select>
              {linkedTask && (
                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={markTaskDoneOnFinish}
                    onChange={(e) => setMarkTaskDoneOnFinish(e.target.checked)}
                  />
                  <span>إتمام عند الإنهاء</span>
                </label>
              )}
            </div>
          </div>
        ) : (
          <div className="active-session-summary-bar">
            <span>
              <Clock size={14} /> المدة المبرمجة: <strong>{formatDuration(plannedMinutes)}</strong>
            </span>
            <span>
              <Coffee size={14} /> الراحة العلمية: <strong>{plan.primaryBreakLabel}</strong>
            </span>
          </div>
        )}

        {lastLoggedBanner && (
          <div className="session-logged-alert" role="status">
            <CheckCircle2 size={18} />
            <span>{lastLoggedBanner}</span>
          </div>
        )}
      </div>

      {/* Right Column: Nature Sounds Studio + Scientific Card + Distraction Parking Lot */}
      <div className="timer-side-stack">
        {/* Ambient Nature Sounds & Alerts Card */}
        <div className="card soundscape-card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                {selectedSound !== 'none' ? (
                  <Volume2 size={18} className="icon-emerald" />
                ) : (
                  <VolumeX size={18} className="icon-accent" />
                )}
                أصوات الطبيعة والتنبيهات
              </h3>
              <p className="card-subtitle">أجواء صوتية هادئة مع تنبيه قوي في نهاية كل جلسة وراحة.</p>
            </div>
            <button
              type="button"
              className={`alert-toggle-chip ${alertsEnabled ? 'active' : ''}`}
              onClick={() => setAlertsEnabled((v) => !v)}
              title="تفعيل أو كتم التنبيه الصوتي القوي عند انتهاء المراحل"
            >
              <BellRing size={14} />
              {alertsEnabled ? 'تنبيه قوي مفعّل' : 'تنبيه صامت'}
            </button>
          </div>

          <div className="sound-grid">
            {AMBIENT_SOUNDS.map((sound) => {
              const isActive = selectedSound === sound.id;
              return (
                <button
                  key={sound.id}
                  type="button"
                  onClick={() => handleToggleSound(sound.id)}
                  className={`sound-tile ${isActive ? 'active' : ''}`}
                >
                  <div className="sound-tile-icon">{SOUND_ICONS[sound.id]}</div>
                  <div className="sound-tile-text">
                    <strong>{sound.name}</strong>
                    <span>{sound.subtitle}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="sound-controls-footer">
            <div className="volume-slider-group">
              <Volume2 size={15} className="icon-accent" />
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={soundVolume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="مستوى صوت الطبيعة"
              />
              <span className="vol-pct">{Math.round(soundVolume * 100)}%</span>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playStrongAlert('focus_end');
              }}
            >
              <BellRing size={14} />
              تجربة التنبيه القوي
            </button>
          </div>
        </div>

        {/* Clean Scientific Explanation Card */}
        <div className="card scientific-card">
          <div className="card-header">
            <h3 className="card-title">
              <Sparkles size={18} className="icon-emerald" />
              التفسير العلمي للراحة
            </h3>
            <span className="scientific-badge">
              {plan.category === 'extended' ? `${focusSteps.length} دورات` : 'دورة واحدة'}
            </span>
          </div>

          <div className="scientific-summary-grid">
            <div className="sci-stat">
              <span className="muted-label">المراجعة</span>
              <strong>{formatDuration(plan.totalStudyMinutes)}</strong>
            </div>
            <div className="sci-stat">
              <span className="muted-label">
                {plan.category === 'extended' ? 'إجمالي الراحة' : 'الراحة الموصى بها'}
              </span>
              <strong className="text-emerald">{plan.primaryBreakLabel}</strong>
            </div>
          </div>

          <div className="scientific-explanation-box">
            <h4>{plan.scientificTitle}</h4>
            <p>{plan.scientificExplanation}</p>
          </div>

          <button
            type="button"
            className="schedule-accordion-btn"
            onClick={() => setScheduleExpanded((s) => !s)}
          >
            <span>جدول الدورات والراحات ({plan.cycles.length} مراحل)</span>
            {scheduleExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {scheduleExpanded && (
            <ul className="cycles-list">
              {plan.cycles.map((step, idx) => {
                const isCurrent = runStatus !== 'idle' && idx === currentStepIndex;
                const isCompleted = runStatus !== 'idle' && idx < currentStepIndex;
                return (
                  <li
                    key={step.id}
                    className={`cycle-item cycle-${step.type} ${isCurrent ? 'is-current' : ''} ${isCompleted ? 'is-completed' : ''}`}
                  >
                    <div className="cycle-item-top">
                      <span className="cycle-name">{step.label}</span>
                      <span className="cycle-duration">{formatDuration(step.durationMinutes)}</span>
                    </div>
                    <p className="cycle-reason">{step.reason}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Distraction Parking Lot */}
        <div className="card parking-lot-card">
          <div className="card-header">
            <div>
              <h3 className="card-title">موقف المشتتات المؤجلة</h3>
              <p className="card-subtitle">أجّل أي فكرة طارئة إلى وقت الراحة دون قطع تركيزك.</p>
            </div>
            <span className="count-pill">{distractions.filter((d) => !d.resolved).length}</span>
          </div>

          <form className="parking-form" onSubmit={handleDistractionSubmit}>
            <input
              type="text"
              value={distractionInput}
              onChange={(e) => setDistractionInput(e.target.value)}
              placeholder="دوّن الفكرة المشتتة هنا وتابع الدراسة..."
              aria-label="تدوين مشتت مؤجل"
            />
            <button type="submit" className="btn btn-secondary">
              <Plus size={16} />
              تأجيل
            </button>
          </form>

          {distractions.length === 0 ? (
            <p className="empty-hint">ذهنك صافٍ الآن. لا توجد مشتتات مؤجلة.</p>
          ) : (
            <ul className="parking-list">
              {distractions.map((item) => (
                <li key={item.id} className={`parking-item ${item.resolved ? 'is-resolved' : ''}`}>
                  <button
                    type="button"
                    className="icon-check-btn"
                    onClick={() => onToggleDistraction(item.id)}
                    title={item.resolved ? 'إعادة للانتظار' : 'تمت المعالجة'}
                  >
                    <Check size={14} />
                  </button>
                  <div className="parking-item-body">
                    <span className="parking-text">{item.text}</span>
                    <span className="parking-time">{formatArabicTime(item.createdAt)}</span>
                  </div>
                  <div className="parking-item-actions">
                    {!deepFocus.active && (
                      <button
                        type="button"
                        className="btn-icon"
                        title="تحويل إلى مهمة دراسية"
                        onClick={() => onConvertDistractionToTask(item.id, item.text)}
                      >
                        <ArrowUpLeft size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-icon danger"
                      title="حذف"
                      onClick={() => onDeleteDistraction(item.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
