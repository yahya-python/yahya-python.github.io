import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Plus,
  Pencil,
  Trash2,
  Link2,
  Check,
  Filter,
  Clock,
  Flame,
  X,
} from 'lucide-react';
import { MentalEffort, STANDARD_SUBJECTS, StudyTask } from '../types/domain';
import { formatDuration } from '../utils/timeFormat';

interface SmartTaskListSectionProps {
  tasks: StudyTask[];
  activeTaskId: string | null;
  onAddTask: (payload: {
    title: string;
    subject: string;
    isCustomSubject: boolean;
    effort: MentalEffort;
    estimatedMinutes: number;
  }) => void;
  onUpdateTask: (
    id: string,
    payload: {
      title: string;
      subject: string;
      isCustomSubject: boolean;
      effort: MentalEffort;
      estimatedMinutes: number;
    }
  ) => void;
  onToggleTaskComplete: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onLinkTaskToTimer: (id: string | null) => void;
}

type StatusFilter = 'all' | 'remaining' | 'completed';

const EFFORT_LABELS: Record<MentalEffort, string> = {
  high: 'جهد مرتفع',
  medium: 'جهد متوسط',
  low: 'جهد منخفض',
};

export const SmartTaskListSection: React.FC<SmartTaskListSectionProps> = ({
  tasks,
  activeTaskId,
  onAddTask,
  onUpdateTask,
  onToggleTaskComplete,
  onDeleteTask,
  onLinkTaskToTimer,
}) => {
  const [title, setTitle] = useState('');
  const [subjectChoice, setSubjectChoice] = useState<string>(STANDARD_SUBJECTS[0]);
  const [customSubject, setCustomSubject] = useState('');
  const [effort, setEffort] = useState<MentalEffort>('high');
  const [estHours, setEstHours] = useState<number>(1);
  const [estMinutes, setEstMinutes] = useState<number>(15);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const availableSubjects = useMemo(() => {
    const set = new Set<string>(STANDARD_SUBJECTS);
    tasks.forEach((t) => set.add(t.subject));
    return Array.from(set);
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (subjectFilter !== 'ALL' && task.subject !== subjectFilter) return false;
      if (statusFilter === 'remaining' && task.completed) return false;
      if (statusFilter === 'completed' && !task.completed) return false;
      return true;
    });
  }, [tasks, subjectFilter, statusFilter]);

  const resetForm = () => {
    setTitle('');
    setSubjectChoice(STANDARD_SUBJECTS[0]);
    setCustomSubject('');
    setEffort('high');
    setEstHours(1);
    setEstMinutes(15);
    setEditingId(null);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('يرجى إدخال عنوان المهمة الدراسية.');
      return;
    }

    const isCustom = subjectChoice === '__custom__';
    const finalSubject = isCustom ? customSubject.trim() : subjectChoice;
    if (!finalSubject) {
      setFormError('يرجى كتابة اسم المادة المخصصة.');
      return;
    }

    const safeH = Math.max(0, Math.min(24, Math.floor(estHours || 0)));
    const safeM = safeH === 24 ? 0 : Math.max(0, Math.min(59, Math.floor(estMinutes || 0)));
    const totalEstimated = safeH * 60 + safeM;

    if (totalEstimated < 5) {
      setFormError('يرجى تحديد مدة تقديرية لا تقل عن 5 دقائق.');
      return;
    }

    const payload = {
      title: trimmedTitle,
      subject: finalSubject,
      isCustomSubject: isCustom,
      effort,
      estimatedMinutes: totalEstimated,
    };

    if (editingId) {
      onUpdateTask(editingId, payload);
    } else {
      onAddTask(payload);
    }
    resetForm();
  };

  const startEditing = (task: StudyTask) => {
    setEditingId(task.id);
    setTitle(task.title);
    if (STANDARD_SUBJECTS.includes(task.subject as (typeof STANDARD_SUBJECTS)[number])) {
      setSubjectChoice(task.subject);
      setCustomSubject('');
    } else {
      setSubjectChoice('__custom__');
      setCustomSubject(task.subject);
    }
    setEffort(task.effort);
    setEstHours(Math.floor(task.estimatedMinutes / 60));
    setEstMinutes(task.estimatedMinutes % 60);
    setFormError(null);
  };

  return (
    <section className="section-grid tasks-layout" aria-label="قائمة المهمات الذكية">
      {/* Add / Edit Task Form */}
      <div className="card task-form-card">
        <div className="card-header">
          <h2 className="card-title">
            <CheckSquare size={20} className="icon-accent" />
            {editingId ? 'تعديل المهمة الدراسية' : 'إضافة مهمة دراسية ذكية'}
          </h2>
          {editingId && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
              <X size={15} />
              إلغاء التعديل
            </button>
          )}
        </div>

        <form className="task-form" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="task-title">عنوان المهمة</label>
            <input
              id="task-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: حل سلسلة تمارين الدوال العددية أو تلخيص درس المنطق"
            />
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="task-subject">المادة الدراسية</label>
              <select
                id="task-subject"
                value={subjectChoice}
                onChange={(e) => setSubjectChoice(e.target.value)}
              >
                {STANDARD_SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
                <option value="__custom__">مادة مخصصة...</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="task-effort">مستوى الجهد الذهني</label>
              <select
                id="task-effort"
                value={effort}
                onChange={(e) => setEffort(e.target.value as MentalEffort)}
              >
                <option value="high">مرتفع (تركيز عميق)</option>
                <option value="medium">متوسط</option>
                <option value="low">منخفض (مراجعة خفيفة)</option>
              </select>
            </div>
          </div>

          {subjectChoice === '__custom__' && (
            <div className="form-field">
              <label htmlFor="task-custom-subject">اسم المادة المخصصة</label>
              <input
                id="task-custom-subject"
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder="مثال: الإنجليزية أو الفلسفة"
              />
            </div>
          )}

          <div className="form-field">
            <label>المدة التقديرية للمهمة (بالساعات والدقائق)</label>
            <div className="estimated-duration-inputs">
              <div className="mini-num">
                <span>ساعات</span>
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={estHours}
                  onChange={(e) => setEstHours(Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
                />
              </div>
              <div className="mini-num">
                <span>دقائق</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  disabled={estHours === 24}
                  value={estHours === 24 ? 0 : estMinutes}
                  onChange={(e) =>
                    setEstMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))
                  }
                />
              </div>
              <div className="est-preview">
                <Clock size={15} />
                <span>{formatDuration(estHours * 60 + (estHours === 24 ? 0 : estMinutes))}</span>
              </div>
            </div>
          </div>

          {formError && <p className="form-error">{formError}</p>}

          <button type="submit" className="btn btn-primary full-width">
            <Plus size={18} />
            {editingId ? 'حفظ التعديلات' : 'إضافة المهمة إلى القائمة'}
          </button>
        </form>
      </div>

      {/* Tasks List & Filters */}
      <div className="card tasks-list-card">
        <div className="card-header wrap-header">
          <div>
            <h2 className="card-title">مهام المراجعة ({filteredTasks.length})</h2>
            <p className="card-subtitle">
              اربط أي مهمة بالمؤقت ليُحتسب وقتك المنجز ضمنها تلقائياً.
            </p>
          </div>

          <div className="status-filters" role="group" aria-label="تصفية حسب الحالة">
            <button
              type="button"
              className={`filter-chip ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              الكل ({tasks.length})
            </button>
            <button
              type="button"
              className={`filter-chip ${statusFilter === 'remaining' ? 'active' : ''}`}
              onClick={() => setStatusFilter('remaining')}
            >
              المتبقية ({tasks.filter((t) => !t.completed).length})
            </button>
            <button
              type="button"
              className={`filter-chip ${statusFilter === 'completed' ? 'active' : ''}`}
              onClick={() => setStatusFilter('completed')}
            >
              المنجزة ({tasks.filter((t) => t.completed).length})
            </button>
          </div>
        </div>

        {/* Subject Filter Bar */}
        <div className="subject-filter-bar">
          <span className="filter-label">
            <Filter size={14} />
            تصفية حسب المادة:
          </span>
          <div className="subject-chips">
            <button
              type="button"
              className={`subject-chip ${subjectFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setSubjectFilter('ALL')}
            >
              كل المواد
            </button>
            {availableSubjects.map((subj) => (
              <button
                key={subj}
                type="button"
                className={`subject-chip ${subjectFilter === subj ? 'active' : ''}`}
                onClick={() => setSubjectFilter(subj)}
              >
                {subj}
              </button>
            ))}
          </div>
        </div>

        {filteredTasks.length === 0 ? (
          <div className="empty-state">
            <p>لا توجد مهام مطابقة للتصفية الحالية.</p>
          </div>
        ) : (
          <ul className="tasks-list">
            {filteredTasks.map((task) => {
              const isLinked = activeTaskId === task.id;
              const progressPct =
                task.estimatedMinutes > 0
                  ? Math.min(100, Math.round((task.spentMinutes / task.estimatedMinutes) * 100))
                  : 0;

              return (
                <li
                  key={task.id}
                  className={`task-item ${task.completed ? 'is-completed' : ''} ${isLinked ? 'is-linked' : ''}`}
                >
                  <button
                    type="button"
                    className={`task-checkbox ${task.completed ? 'checked' : ''}`}
                    onClick={() => onToggleTaskComplete(task.id)}
                    aria-label={task.completed ? 'إلغاء إتمام المهمة' : 'تحديد المهمة كمكتملة'}
                  >
                    {task.completed && <Check size={14} />}
                  </button>

                  <div className="task-body">
                    <div className="task-top-row">
                      <h3 className="task-title">{task.title}</h3>
                      <div className="task-badges">
                        <span className="badge subject-badge">{task.subject}</span>
                        <span className={`badge effort-badge effort-${task.effort}`}>
                          <Flame size={12} />
                          {EFFORT_LABELS[task.effort]}
                        </span>
                        {task.completed ? (
                          <span className="badge status-done">مكتملة</span>
                        ) : task.inProgress || isLinked || task.spentMinutes > 0 ? (
                          <span className="badge status-progress">قيد الإنجاز</span>
                        ) : null}
                      </div>
                    </div>

                    <div className="task-meta-row">
                      <span>
                        المدة التقديرية: <strong>{formatDuration(task.estimatedMinutes)}</strong>
                      </span>
                      {task.spentMinutes > 0 && (
                        <span>
                          الوقت المنجز: <strong className="text-emerald">{formatDuration(task.spentMinutes)}</strong>
                        </span>
                      )}
                    </div>

                    {task.spentMinutes > 0 && (
                      <div className="task-mini-progress" aria-hidden="true">
                        <div className="task-mini-fill" style={{ width: `${progressPct}%` }} />
                      </div>
                    )}
                  </div>

                  <div className="task-actions">
                    {!task.completed && (
                      <button
                        type="button"
                        className={`btn btn-sm ${isLinked ? 'btn-emerald' : 'btn-secondary'}`}
                        onClick={() => onLinkTaskToTimer(isLinked ? null : task.id)}
                      >
                        <Link2 size={14} />
                        {isLinked ? 'مرتبطة بالمؤقت' : 'ربط بالمؤقت'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-icon"
                      title="تعديل المهمة"
                      onClick={() => startEditing(task)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon danger"
                      title="حذف المهمة"
                      onClick={() => onDeleteTask(task.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
