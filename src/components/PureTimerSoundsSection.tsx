import React, { useEffect, useRef, useState } from 'react';
import { StudySession } from '../types/domain';
import { formatCountdown, formatDuration, getLocalDateKey } from '../utils/timeFormat';
import { clampStudyDuration } from '../utils/ultradian';
import { AMBIENT_SOUNDS, AmbientSoundId, soundEngine } from '../utils/soundEngine';

interface PureTimerSoundsSectionProps {
  onCompleteSession: (
    session: Omit<StudySession, 'id'>,
    markLinkedTaskDone: boolean
  ) => void;
}

const SIMPLE_PRESETS = [15, 45, 90, 180];

export const PureTimerSoundsSection: React.FC<PureTimerSoundsSectionProps> = ({
  onCompleteSession,
}) => {
  const [hoursInput, setHoursInput] = useState(1);
  const [minutesInput, setMinutesInput] = useState(0);
  const [totalMinutes, setTotalMinutes] = useState(60);

  const [status, setStatus] = useState<'idle' | 'running' | 'paused'>('idle');
  const [remainingSeconds, setRemainingSeconds] = useState(60 * 60);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [startedAtIso, setStartedAtIso] = useState<string | null>(null);
  const [finishedBanner, setFinishedBanner] = useState<string | null>(null);

  const [activeSound, setActiveSound] = useState<AmbientSoundId>(() => soundEngine.getActiveSound());
  const [volume, setVolume] = useState(0.45);

  const elapsedRef = useRef(elapsedSeconds);
  elapsedRef.current = elapsedSeconds;

  useEffect(() => {
    return () => {
      soundEngine.stopAmbient();
      soundEngine.stopAlert();
    };
  }, []);

  const applyMinutes = (h: number, m: number) => {
    const clamped = clampStudyDuration(h, m);
    setHoursInput(clamped.hours);
    setMinutesInput(clamped.minutes);
    setTotalMinutes(clamped.totalMinutes);
    if (status === 'idle') {
      setRemainingSeconds(clamped.totalMinutes * 60);
    }
  };

  const finishSession = (explicitElapsed?: number) => {
    const secs = explicitElapsed ?? elapsedRef.current;
    const mins = Math.max(1, Math.round(secs / 60));
    if (secs >= 30) {
      const nowIso = new Date().toISOString();
      onCompleteSession(
        {
          subject: 'مؤقت هادئ',
          plannedMinutes: totalMinutes,
          completedMinutes: mins,
          breakMinutesEarned: 0,
          startedAt: startedAtIso ?? nowIso,
          endedAt: nowIso,
          dateKey: getLocalDateKey(),
        },
        false
      );
      setFinishedBanner(`تمت الجلسة بنجاح (${formatDuration(mins)}).`);
    }
    setStatus('idle');
    setElapsedSeconds(0);
    setStartedAtIso(null);
    setRemainingSeconds(totalMinutes * 60);
  };

  useEffect(() => {
    if (status !== 'running') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setRemainingSeconds((prev) => {
        if (prev > 1) return prev - 1;
        soundEngine.playStrongAlert('focus_end');
        window.setTimeout(() => finishSession(elapsedRef.current + 1), 60);
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const handleStart = () => {
    soundEngine.unlock();
    setFinishedBanner(null);
    if (status === 'idle') {
      const clamped = clampStudyDuration(hoursInput, minutesInput);
      setHoursInput(clamped.hours);
      setMinutesInput(clamped.minutes);
      setTotalMinutes(clamped.totalMinutes);
      setRemainingSeconds(clamped.totalMinutes * 60);
      setElapsedSeconds(0);
      setStartedAtIso(new Date().toISOString());
    }
    setStatus('running');
  };

  const handleReset = () => {
    soundEngine.stopAlert();
    setStatus('idle');
    setElapsedSeconds(0);
    setStartedAtIso(null);
    setRemainingSeconds(totalMinutes * 60);
  };

  const handleSelectSound = (id: AmbientSoundId) => {
    soundEngine.unlock();
    if (id === 'none' || activeSound === id) {
      soundEngine.stopAmbient();
      setActiveSound('none');
    } else {
      soundEngine.setVolume(volume);
      soundEngine.playAmbient(id);
      setActiveSound(id);
    }
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    soundEngine.setVolume(val);
  };

  const totalSecs = totalMinutes * 60;
  const fraction = totalSecs > 0 ? Math.min(1, Math.max(0, (totalSecs - remainingSeconds) / totalSecs)) : 0;
  const radius = 108;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - fraction);

  return (
    <section className="pure-timer-layout" aria-label="المؤقت الصافي وأصوات الطبيعة">
      {/* Minimalist Timer */}
      <div className="card pure-timer-card">
        <div className="pure-header">
          <h2>المؤقت الصافي</h2>
          <span className="pure-duration-tag">{formatDuration(totalMinutes)}</span>
        </div>

        <div className="pure-ring-stage">
          <div className="ring-wrapper hero-ring">
            <svg className="progress-ring" width="244" height="244" viewBox="0 0 244 244">
              <circle className="ring-track" cx="122" cy="122" r={radius} />
              <circle
                className="ring-fill"
                cx="122"
                cy="122"
                r={radius}
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="ring-center">
              <span className="countdown-digits hero-digits" dir="ltr">
                {formatCountdown(remainingSeconds)}
              </span>
              <span className="countdown-meta">
                {status === 'running'
                  ? 'تركيز جارٍ'
                  : status === 'paused'
                    ? 'متوقف مؤقتاً'
                    : 'جاهز للبدء'}
              </span>
            </div>
          </div>

          <div className="pure-actions">
            {status === 'idle' && (
              <button type="button" className="btn btn-primary btn-lg" onClick={handleStart}>
                بدء المؤقت
              </button>
            )}
            {status === 'running' && (
              <button
                type="button"
                className="btn btn-secondary btn-lg"
                onClick={() => setStatus('paused')}
              >
                إيقاف مؤقت
              </button>
            )}
            {status === 'paused' && (
              <button type="button" className="btn btn-primary btn-lg" onClick={handleStart}>
                استئناف
              </button>
            )}
            {status !== 'idle' && (
              <>
                <button
                  type="button"
                  className="btn btn-emerald"
                  onClick={() => finishSession()}
                >
                  إنهاء وتسجيل
                </button>
                <button type="button" className="btn btn-ghost" onClick={handleReset}>
                  إعادة ضبط
                </button>
              </>
            )}
          </div>
        </div>

        {status === 'idle' && (
          <div className="pure-duration-bar">
            <div className="pure-inputs">
              <label>
                <span>ساعات</span>
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={hoursInput}
                  onChange={(e) => {
                    const h = Math.max(0, Math.min(24, Number(e.target.value) || 0));
                    const m = h === 24 ? 0 : minutesInput;
                    setHoursInput(h);
                    setMinutesInput(m);
                    if (h * 60 + m >= 15) applyMinutes(h, m);
                  }}
                  onBlur={() => applyMinutes(hoursInput, minutesInput)}
                />
              </label>
              <label>
                <span>دقائق</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  disabled={hoursInput === 24}
                  value={minutesInput}
                  onChange={(e) => {
                    const m = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                    setMinutesInput(m);
                    if (hoursInput * 60 + m >= 15) applyMinutes(hoursInput, m);
                  }}
                  onBlur={() => applyMinutes(hoursInput, minutesInput)}
                />
              </label>
            </div>

            <div className="presets-row">
              {SIMPLE_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  className={`preset-btn ${totalMinutes === mins ? 'active' : ''}`}
                  onClick={() => applyMinutes(Math.floor(mins / 60), mins % 60)}
                >
                  {formatDuration(mins)}
                </button>
              ))}
            </div>
          </div>
        )}

        {finishedBanner && (
          <div className="session-logged-alert" role="status">
            <span>{finishedBanner}</span>
          </div>
        )}
      </div>

      {/* Minimalist Natural Sounds Panel (No Icon Clutter) */}
      <div className="card pure-sounds-card">
        <div className="pure-header">
          <h2>أصوات الطبيعة</h2>
          {activeSound !== 'none' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => handleSelectSound('none')}
            >
              إيقاف الصوت
            </button>
          )}
        </div>
        <p className="card-subtitle">اختر صوتاً طبيعياً هادئاً يرافقك أثناء القراءة والتمارين.</p>

        <div className="pure-sound-list">
          {AMBIENT_SOUNDS.map((sound) => {
            const isSelected = activeSound === sound.id;
            return (
              <button
                key={sound.id}
                type="button"
                className={`pure-sound-row ${isSelected ? 'active' : ''}`}
                onClick={() => handleSelectSound(sound.id)}
              >
                <div className="pure-sound-copy">
                  <strong>{sound.name}</strong>
                  <span>{sound.subtitle}</span>
                </div>
                <span className="pure-sound-state">{isSelected ? 'يعمل الآن' : 'تشغيل'}</span>
              </button>
            );
          })}
        </div>

        <div className="pure-volume-row">
          <span>مستوى الصوت</span>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => handleVolumeChange(Number(e.target.value))}
            aria-label="مستوى صوت الطبيعة"
          />
          <span>{Math.round(volume * 100)}%</span>
        </div>
      </div>
    </section>
  );
};
