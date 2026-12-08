import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Plus,
  Check,
  Pencil,
  Trash2,
  ArrowUpDown,
  X,
  Play,
} from 'lucide-react';
import {
  CommitmentKind,
  DifficultyLevel,
  STANDARD_SUBJECTS,
  StudyCommitment,
} from '../types/domain';
import { formatArabicDate, formatDuration, getLocalDateKey } from '../utils/timeFormat';
import {
  COMMITMENT_KIND_LABELS,
  CommitmentSortMode,
  DIFFICULTY_LABELS,
  getRelativeDueInfo,
  sortCommitments,
} from '../utils/commitments';

interface CommitmentsSectionProps {
  commitments: StudyCommitment[];
  onAddCommitment: (payload: Omit<StudyCommitment, 'id' | 'completed' | 'createdAt'>) => void;
  onUpdateCommitment: (
    id: string,
    payload: Omit<StudyCommitment, 'id' | 'completed' | 'createdAt'>
  ) => void;
  onToggleCommitment: (id: string) => void;
  onDeleteCommitment: (id: string) => void;
  onSendToTimerTask: (commitment: StudyCommitment) => void;
}

const SORT_OPTIONS: Array<{ id: CommitmentSortMode; label: string }> = [
  { id: 'closest', label: 'من الأقرب إلى الأبعد' },
  { id: 'farthest', label: 'من الأبعد إلى الأقرب' },
  { id: 'hardest', label: 'من الأصعب إلى الأسهل' },
  { id: 'easiest', label: 'من الأسهل إلى الأصعب' },
];

export const CommitmentsSection: React.FC<CommitmentsSectionProps> = ({
  commitments,
  onAddCommitment,
  onUpdateCommitment,
  onToggleCommitment,
  onDeleteCommitment,
  onSendToTimerTask,
}) => {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<CommitmentKind>('exam');
  const [subjectChoice, setSubjectChoice] = useState<string>(STANDARD_SUBJECTS[0]);
  const [customSubject, setCustomSubject] = useState('');
  const [dueDate, setDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return getLocalDateKey(d);
  });
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(3);
  const [estHours, setEstHours] = useState(1);
  const [estMinutes, setEstMinutes] = useState(30);
  const [notes, setNotes] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [sortMode, setSortMode] = useState<CommitmentSortMode>('closest');
  const [kindFilter, setKindFilter] = useState<CommitmentKind | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'remaining' | 'all' | 'completed'>('remaining');

  const pendingCommitments = useMemo(
    () => commitments.filter((c) => !c.completed),
    [commitments]
  );

  const closestPending = useMemo(
    () => sortCommitments(pendingCommitments, 'closest')[0] ?? null,
    [pendingCommitments]
  );

  const hardestPending = useMemo(
    () => sortCommitments(pendingCommitments, 'hardest')[0] ?? null,
    [pendingCommitments]
  );

  const visibleList = useMemo(() => {
    const filtered = commitments.filter((item) => {
      if (kindFilter !== 'ALL' && item.kind !== kindFilter) return false;
      if (statusFilter === 'remaining' && item.completed) return false;
      if (statusFilter === 'completed' && !item.completed) return false;
      return true;
    });
    return sortCommitments(filtered, sortMode);
  }, [commitments, kindFilter, statusFilter, sortMode]);

  const resetForm = () => {
    setTitle('');
    setKind('exam');
    setSubjectChoice(STANDARD_SUBJECTS[0]);
    setCustomSubject('');
    const d = new Date();
    d.setDate(d.getDate() + 3);
    setDueDate(getLocalDateKey(d));
    setDifficulty(3);
    setEstHours(1);
    setEstMinutes(30);
    setNotes('');
    setEditingId(null);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError('يرجى كتابة عنوان الامتحان أو التمرين.');
      return;
    }
    const finalSubject =
      subjectChoice === '__custom__' ? customSubject.trim() : subjectChoice;
    if (!finalSubject) {
      setFormError('يرجى إدخال اسم المادة.');
      return;
    }
    if (!dueDate) {
      setFormError('يرجى تحديد تاريخ الموعد.');
      return;
    }

    const safeH = Math.max(0, Math.min(24, Math.floor(estHours || 0)));
    const safeM = safeH === 24 ? 0 : Math.max(0, Math.min(59, Math.floor(estMinutes || 0)));
    const estimatedMinutes = Math.max(15, safeH * 60 + safeM);

    const payload = {
      title: trimmed,
      kind,
      subject: finalSubject,
      dueDate,
      difficulty,
      estimatedMinutes,
      notes: notes.trim() || undefined,
    };

    if (editingId) {
      onUpdateCommitment(editingId, payload);
    } else {
      onAddCommitment(payload);
    }
    resetForm();
  };

  const startEdit = (item: StudyCommitment) => {
    setEditingId(item.id);
    setTitle(item.title);
    setKind(item.kind);
    if (STANDARD_SUBJECTS.includes(item.subject as (typeof STANDARD_SUBJECTS)[number])) {
      setSubjectChoice(item.subject);
      setCustomSubject('');
    } else {
      setSubjectChoice('__custom__');
      setCustomSubject(item.subject);
    }
    setDueDate(item.dueDate);
    setDifficulty(item.difficulty);
    setEstHours(Math.floor(item.estimatedMinutes / 60));
    setEstMinutes(item.estimatedMinutes % 60);
    setNotes(item.notes ?? '');
    setFormError(null);
  };

  return (
    <section className="commitments-stack" aria-label="ما يجب علي فعله وما يتبعني">
      {/* Top Overview Strip */}
      <div className="commitments-summary-grid">
        <div className="card summary-mini-card">
          <span className="kpi-label">الأقرب موعداً</span>
          {closestPending ? (
            <>
              <strong className="summary-main-title">{closestPending.title}</strong>
              <span className="kpi-sub">
                {closestPending.subject} • {getRelativeDueInfo(closestPending.dueDate).label}
              </span>
            </>
          ) : (
            <span className="kpi-sub">لا توجد التزامات متبقية</span>
          )}
        </div>

        <div className="card summary-mini-card">
          <span className="kpi-label">الأصعب حالياً</span>
          {hardestPending ? (
            <>
              <strong className="summary-main-title">{hardestPending.title}</strong>
              <span className="kpi-sub">
                {DIFFICULTY_LABELS[hardestPending.difficulty]} • {hardestPending.subject}
              </span>
            </>
          ) : (
            <span className="kpi-sub">لا توجد التزامات متبقية</span>
          )}
        </div>

        <div className="card summary-mini-card">
          <span className="kpi-label">المتبقي عليك</span>
          <strong className="summary-main-title">
            {pendingCommitments.length} التزامات قادمة
          </strong>
          <span className="kpi-sub">
            المنجز: {commitments.length - pendingCommitments.length} من أصل {commitments.length}
          </span>
        </div>
      </div>

      {/* Main Split: Form + Sortable List */}
      <div className="section-grid tasks-layout">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <CalendarClock size={20} className="icon-accent" />
              {editingId ? 'تعديل الالتزام' : 'إضافة امتحان أو تمرين قادم'}
            </h2>
            {editingId && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
                <X size={15} />
                إلغاء
              </button>
            )}
          </div>

          <form className="task-form" onSubmit={handleSubmit}>
            <div className="form-field">
              <label htmlFor="commit-title">ما يجب فعله</label>
              <input
                id="commit-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: فرض محروس الرياضيات، سلسلة تمارين النهايات..."
              />
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="commit-kind">النوع</label>
                <select
                  id="commit-kind"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as CommitmentKind)}
                >
                  <option value="exam">امتحان / فرض محروس</option>
                  <option value="exercise">تمارين / سلسلة</option>
                  <option value="homework">فرض منزلي / واجب</option>
                  <option value="revision">تلخيص / مراجعة</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="commit-subject">المادة</label>
                <select
                  id="commit-subject"
                  value={subjectChoice}
                  onChange={(e) => setSubjectChoice(e.target.value)}
                >
                  {STANDARD_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  <option value="__custom__">مادة مخصصة...</option>
                </select>
              </div>
            </div>

            {subjectChoice === '__custom__' && (
              <div className="form-field">
                <label htmlFor="commit-custom-subject">اسم المادة المخصصة</label>
                <input
                  id="commit-custom-subject"
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="مثال: الفلسفة أو الإنجليزية"
                />
              </div>
            )}

            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="commit-date">تاريخ الموعد</label>
                <input
                  id="commit-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="commit-difficulty">مستوى الصعوبة</label>
                <select
                  id="commit-difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(Number(e.target.value) as DifficultyLevel)}
                >
                  <option value={1}>1 — سهل</option>
                  <option value={2}>2 — متوسط</option>
                  <option value={3}>3 — صعب</option>
                  <option value={4}>4 — صعب جداً</option>
                </select>
              </div>
            </div>

            <div className="form-field">
              <label>المدة التقديرية للتحضير</label>
              <div className="estimated-duration-inputs">
                <div className="mini-num">
                  <span>ساعات</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={estHours}
                    onChange={(e) =>
                      setEstHours(Math.max(0, Math.min(24, Number(e.target.value) || 0)))
                    }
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
                  <span>
                    {formatDuration(
                      Math.max(15, estHours * 60 + (estHours === 24 ? 0 : estMinutes))
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="commit-notes">ملاحظات (اختياري)</label>
              <input
                id="commit-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="الدروس المشمولة أو الصفحات المطلوبة..."
              />
            </div>

            {formError && <p className="form-error">{formError}</p>}

            <button type="submit" className="btn btn-primary full-width">
              <Plus size={18} />
              {editingId ? 'حفظ التعديلات' : 'إضافة إلى جدول الالتزامات'}
            </button>
          </form>
        </div>

        {/* Sortable & Filterable Commitments List */}
        <div className="card">
          <div className="card-header wrap-header">
            <div>
              <h2 className="card-title">ما يجب عليّ فعله وما يتبعني ({visibleList.length})</h2>
              <p className="card-subtitle">
                رتّب امتحاناتك وتمارينك حسب الأقرب والأبعد أو الأصعب والأسهل.
              </p>
            </div>

            <div className="status-filters">
              <button
                type="button"
                className={`filter-chip ${statusFilter === 'remaining' ? 'active' : ''}`}
                onClick={() => setStatusFilter('remaining')}
              >
                المتبقية
              </button>
              <button
                type="button"
                className={`filter-chip ${statusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                الكل
              </button>
              <button
                type="button"
                className={`filter-chip ${statusFilter === 'completed' ? 'active' : ''}`}
                onClick={() => setStatusFilter('completed')}
              >
                المنجزة
              </button>
            </div>
          </div>

          {/* Sort Controls */}
          <div className="sort-toolbar">
            <span className="filter-label">
              <ArrowUpDown size={14} />
              الترتيب:
            </span>
            <div className="sort-pills">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`subject-chip ${sortMode === opt.id ? 'active' : ''}`}
                  onClick={() => setSortMode(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Kind Filter */}
          <div className="subject-filter-bar">
            <div className="subject-chips">
              <button
                type="button"
                className={`subject-chip ${kindFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setKindFilter('ALL')}
              >
                الكل
              </button>
              {(Object.keys(COMMITMENT_KIND_LABELS) as CommitmentKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`subject-chip ${kindFilter === k ? 'active' : ''}`}
                  onClick={() => setKindFilter(k)}
                >
                  {COMMITMENT_KIND_LABELS[k]}
                </button>
              ))}
            </div>
          </div>

          {visibleList.length === 0 ? (
            <div className="empty-state">
              <p>لا توجد التزامات في هذا العرض حالياً.</p>
            </div>
          ) : (
            <ul className="tasks-list">
              {visibleList.map((item) => {
                const dueInfo = getRelativeDueInfo(item.dueDate);
                return (
                  <li
                    key={item.id}
                    className={`task-item ${item.completed ? 'is-completed' : ''}`}
                  >
                    <button
                      type="button"
                      className={`task-checkbox ${item.completed ? 'checked' : ''}`}
                      onClick={() => onToggleCommitment(item.id)}
                      aria-label={item.completed ? 'إلغاء الإتمام' : 'تحديد كمنجز'}
                    >
                      {item.completed && <Check size={14} />}
                    </button>

                    <div className="task-body">
                      <div className="task-top-row">
                        <h3 className="task-title">{item.title}</h3>
                        <div className="task-badges">
                          <span className="badge subject-badge">{item.subject}</span>
                          <span className={`badge kind-badge kind-${item.kind}`}>
                            {COMMITMENT_KIND_LABELS[item.kind]}
                          </span>
                          <span className={`badge diff-badge diff-${item.difficulty}`}>
                            {DIFFICULTY_LABELS[item.difficulty]}
                          </span>
                        </div>
                      </div>

                      <div className="task-meta-row">
                        <span className={`due-pill urgency-${dueInfo.urgency}`}>
                          {dueInfo.label} ({formatArabicDate(item.dueDate)})
                        </span>
                        <span>
                          التحضير المقدر: <strong>{formatDuration(item.estimatedMinutes)}</strong>
                        </span>
                      </div>

                      {item.notes && <p className="commitment-notes">{item.notes}</p>}
                    </div>

                    <div className="task-actions">
                      {!item.completed && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onSendToTimerTask(item)}
                          title="إنشاء مهمة وفتحها في المؤقت"
                        >
                          <Play size={13} />
                          ابدأ بالمؤقت
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-icon"
                        title="تعديل"
                        onClick={() => startEdit(item)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn-icon danger"
                        title="حذف"
                        onClick={() => onDeleteCommitment(item.id)}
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
      </div>
    </section>
  );
};
