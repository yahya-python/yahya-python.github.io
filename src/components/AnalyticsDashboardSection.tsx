import React, { useMemo } from 'react';
import { BarChart3, Clock, Hourglass, CheckCircle2, Flame, ShieldCheck, Lock } from 'lucide-react';
import { StudySession, StudyTask, VerifiedDayLog } from '../types/domain';
import { computeDashboardMetrics } from '../utils/analytics';
import { formatArabicTime, formatDuration } from '../utils/timeFormat';

interface AnalyticsDashboardSectionProps {
  tasks: StudyTask[];
  sessions: StudySession[];
  verifiedLogs: VerifiedDayLog[];
  onGoToVerification: () => void;
}

export const AnalyticsDashboardSection: React.FC<AnalyticsDashboardSectionProps> = ({
  tasks,
  sessions,
  verifiedLogs,
  onGoToVerification,
}) => {
  const metrics = useMemo(
    () => computeDashboardMetrics(tasks, sessions, verifiedLogs),
    [tasks, sessions, verifiedLogs]
  );

  const recentSessions = useMemo(
    () => [...sessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt)).slice(0, 6),
    [sessions]
  );

  return (
    <section className="dashboard-stack" aria-label="لوحة الإحصائيات والتقدم">
      {/* Top KPI Cards */}
      <div className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-icon kpi-emerald">
            <Clock size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">الوقت المنجز اليوم</span>
            <strong className="kpi-value">{formatDuration(metrics.todayMinutes)}</strong>
            <span className="kpi-sub">
              الأسبوع الحالي: <strong>{formatDuration(metrics.weekMinutes)}</strong>
            </span>
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-icon kpi-blue">
            <Hourglass size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">الوقت المتبقي للمهام</span>
            <strong className="kpi-value">{formatDuration(metrics.remainingTaskMinutes)}</strong>
            <span className="kpi-sub">
              المهام المتبقية: {metrics.totalTasksCount - metrics.completedTasksCount} من أصل{' '}
              {metrics.totalTasksCount}
            </span>
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-icon kpi-teal">
            <CheckCircle2 size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">نسبة الإنجاز</span>
            <strong className="kpi-value">{metrics.completionPercentage}%</strong>
            <div className="kpi-progress-bar" aria-hidden="true">
              <div
                className="kpi-progress-fill"
                style={{ width: `${metrics.completionPercentage}%` }}
              />
            </div>
            <span className="kpi-sub">
              {metrics.completedTasksCount} مكتملة / {metrics.totalTasksCount} إجمالاً
            </span>
          </div>
        </div>

        <div className="card kpi-card streak-card">
          <div className={`kpi-icon ${metrics.isTodayVerified ? 'kpi-emerald' : 'kpi-amber'}`}>
            <Flame size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">سلسلة الالتزام اليومي (Streak)</span>
            <strong className="kpi-value">
              {metrics.streakDays} {metrics.streakDays === 1 ? 'يوم' : 'أيام'} موثقة
            </strong>
            {metrics.isTodayVerified ? (
              <span className="streak-status verified">
                <ShieldCheck size={14} />
                تم توثيق اليوم واحتسابه في السلسلة
              </span>
            ) : (
              <button type="button" className="streak-verify-link" onClick={onGoToVerification}>
                <Lock size={13} />
                اليوم غير موثق بعد — وثّق بالذكاء الاصطناعي لاحتسابه
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Subject Distribution & Recent Sessions */}
      <div className="section-grid analytics-lower-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <BarChart3 size={20} className="icon-accent" />
                توزيع المجهود حسب المواد
              </h2>
              <p className="card-subtitle">
                موازنة وقت المراجعة بين المواد الأساسية في مسلك العلوم الرياضية.
              </p>
            </div>
          </div>

          {metrics.subjectBreakdown.length === 0 ? (
            <div className="empty-state">
              <p>لم تُسجّل جلسات مراجعة بعد. ابدأ أول جلسة من المؤقت لتظهر إحصائيات المواد هنا.</p>
            </div>
          ) : (
            <ul className="subject-bars-list">
              {metrics.subjectBreakdown.map((item) => (
                <li key={item.subject} className="subject-bar-item">
                  <div className="subject-bar-header">
                    <span className="subject-bar-name">{item.subject}</span>
                    <span className="subject-bar-stats">
                      <strong>{formatDuration(item.minutes)}</strong>
                      <span className="pct-muted">({item.percentage}%)</span>
                    </span>
                  </div>
                  <div className="subject-bar-track">
                    <div
                      className="subject-bar-fill"
                      style={{ width: `${Math.max(4, item.percentage)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">أحدث الجلسات المسجلة</h2>
              <p className="card-subtitle">
                ملخص الجلسات المنجزة (تُضاف للإحصائيات الزمنية دون فتح التوثيق اليومي تلقائياً).
              </p>
            </div>
          </div>

          {recentSessions.length === 0 ? (
            <div className="empty-state">
              <p>لا توجد جلسات مكتملة حتى الآن.</p>
            </div>
          ) : (
            <ul className="recent-sessions-list">
              {recentSessions.map((session) => (
                <li key={session.id} className="recent-session-item">
                  <div>
                    <strong className="session-subject">{session.subject}</strong>
                    {session.taskTitle && <span className="session-task-name">{session.taskTitle}</span>}
                  </div>
                  <div className="session-right">
                    <span className="badge status-done">
                      {formatDuration(session.completedMinutes)}
                    </span>
                    <span className="session-time">{formatArabicTime(session.endedAt)}</span>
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
