import React, { useEffect, useMemo, useState } from 'react';
import {
  Lock,
  ShieldCheck,
  Upload,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Settings,
  Image as ImageIcon,
  FileText,
  Send,
  CalendarCheck,
  RefreshCw,
  BookOpen,
  Filter,
  PlusCircle,
} from 'lucide-react';
import {
  AISettings,
  AIProviderMode,
  STANDARD_SUBJECTS,
  StudySession,
  StudyTask,
  VerifiedDayLog,
} from '../types/domain';
import {
  AIVerificationResult,
  compressImageForArchive,
  MIN_EXPLANATION_CHARS,
  MIN_EXPLANATION_WORDS,
  verifyActivityWithAI,
} from '../services/aiVerification';
import { formatArabicDate, formatArabicTime, formatDuration, getLocalDateKey } from '../utils/timeFormat';

interface DailyActivityLogSectionProps {
  verifiedLogs: VerifiedDayLog[];
  sessions: StudySession[];
  tasks: StudyTask[];
  aiSettings: AISettings;
  onUpdateAISettings: (settings: AISettings) => void;
  onSaveVerifiedLog: (log: VerifiedDayLog) => void;
}

export const DailyActivityLogSection: React.FC<DailyActivityLogSectionProps> = ({
  verifiedLogs,
  sessions,
  tasks,
  aiSettings,
  onUpdateAISettings,
  onSaveVerifiedLog,
}) => {
  const todayKey = getLocalDateKey();
  const todayVerifiedLogs = useMemo(
    () => verifiedLogs.filter((l) => l.dateKey === todayKey),
    [verifiedLogs, todayKey]
  );

  const todayStudyMinutes = useMemo(
    () =>
      sessions
        .filter((s) => s.dateKey === todayKey)
        .reduce((acc, s) => acc + s.completedMinutes, 0),
    [sessions, todayKey]
  );

  // Subject & optional task selection before verification
  const [subjectChoice, setSubjectChoice] = useState<string>(STANDARD_SUBJECTS[0]);
  const [customSubject, setCustomSubject] = useState<string>('');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');

  const [explanation, setExplanation] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<AIVerificationResult | null>(null);
  const [lastAcceptedNotice, setLastAcceptedNotice] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  // Archive filter by subject
  const [archiveSubjectFilter, setArchiveSubjectFilter] = useState<string>('ALL');

  const [draftProvider, setDraftProvider] = useState<AIProviderMode>(aiSettings.provider);
  const [draftApiKey, setDraftApiKey] = useState<string>(aiSettings.apiKey);
  const [draftModel, setDraftModel] = useState<string>(aiSettings.model);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  const effectiveSubject = useMemo(
    () => (subjectChoice === '__custom__' ? customSubject.trim() : subjectChoice),
    [subjectChoice, customSubject]
  );

  const matchingTasks = useMemo(
    () => tasks.filter((t) => !effectiveSubject || t.subject === effectiveSubject),
    [tasks, effectiveSubject]
  );

  const wordCount = useMemo(() => {
    const cleaned = explanation.trim().replace(/\s+/g, ' ');
    return cleaned ? cleaned.split(' ').filter((w) => w.length >= 2).length : 0;
  }, [explanation]);

  const charCount = explanation.trim().length;

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setVerificationResult({
        verified: false,
        score: 0,
        feedback: 'الملف المختار ليس صورة صالحة.',
        rejectionReasons: ['يرجى اختيار ملف صورة (JPG, PNG, WEBP).'],
        improvementTips: ['التقط صورة لدفتر المراجعة أو أوراق التمارين وأعد المحاولة.'],
        mode: 'mock',
        detectedTopics: [],
      });
      return;
    }

    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    setVerificationResult(null);
    setLastAcceptedNotice(null);
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setLastAcceptedNotice(null);

    if (!effectiveSubject) {
      setVerificationResult({
        verified: false,
        score: 0,
        feedback: 'يرجى تحديد المادة الدراسية قبل إرسال التوثيق.',
        rejectionReasons: ['لم يتم تحديد المادة الدراسية لتنظيم هذا العمل.'],
        improvementTips: ['اختر المادة من القائمة أو اكتب اسم المادة المخصصة.'],
        mode: 'mock',
        detectedTopics: [],
      });
      return;
    }

    if (!imageFile) {
      setVerificationResult({
        verified: false,
        score: 0,
        feedback: 'لا يمكن إرسال الطلب بدون صورة العمل المنجز.',
        rejectionReasons: ['الخطوة 2 غير مكتملة: يجب تصوير ورفع صفحة الدفتر أو التمارين المحلولة.'],
        improvementTips: ['ارفع صورة واضحة لعملك الدراسي ثم أعد الإرسال للذكاء الاصطناعي.'],
        mode: 'mock',
        detectedTopics: [],
      });
      return;
    }

    setIsVerifying(true);
    setVerificationResult(null);

    try {
      const result = await verifyActivityWithAI(
        explanation,
        imageFile,
        aiSettings,
        effectiveSubject
      );
      setVerificationResult(result);

      if (result.verified) {
        const compressedDataUrl = await compressImageForArchive(imageFile);
        const linkedTask = tasks.find((t) => t.id === selectedTaskId);
        const newLog: VerifiedDayLog = {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          dateKey: todayKey,
          subject: effectiveSubject,
          taskId: linkedTask?.id,
          taskTitle: linkedTask?.title,
          explanation: explanation.trim(),
          imagePreviewDataUrl: compressedDataUrl,
          imageFileName: imageFile.name,
          verifiedAt: new Date().toISOString(),
          studyMinutesOnDay: todayStudyMinutes,
          aiFeedback: result.feedback,
          aiScore: result.score,
          aiMode: result.mode,
        };
        onSaveVerifiedLog(newLog);
        setLastAcceptedNotice(
          `تم توثيق وحفظ عملك في «${effectiveSubject}» بتقييم ${result.score}%! يمكنك إرسال توثيقات إضافية لأي مادة أو عمل آخر أدناه.`
        );
        // Reset submission fields so student can easily submit another verification
        setExplanation('');
        setSelectedTaskId('');
        if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
        setImageFile(null);
        setImagePreviewUrl(null);
      }
    } catch (err) {
      setVerificationResult({
        verified: false,
        score: 0,
        feedback: 'حدث خطأ أثناء معالجة التحقق.',
        rejectionReasons: [err instanceof Error ? err.message : 'خطأ غير متوقع'],
        improvementTips: ['تأكد من صلاحية الصورة وحاول مجدداً.'],
        mode: 'mock',
        detectedTopics: [],
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSaveAISettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateAISettings({
      provider: draftProvider,
      apiKey: draftApiKey.trim(),
      model:
        draftModel.trim() ||
        (draftProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash'),
    });
    setShowSettings(false);
  };

  const archiveSubjects = useMemo(() => {
    const set = new Set<string>();
    verifiedLogs.forEach((l) => set.add(l.subject));
    return Array.from(set);
  }, [verifiedLogs]);

  const sortedArchive = useMemo(() => {
    return [...verifiedLogs]
      .filter((l) => archiveSubjectFilter === 'ALL' || l.subject === archiveSubjectFilter)
      .sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt));
  }, [verifiedLogs, archiveSubjectFilter]);

  const isTodayUnlocked = todayVerifiedLogs.length > 0;

  return (
    <section className="activity-log-stack" aria-label="سجل النشاط اليومي الموثق بالذكاء الاصطناعي">
      {/* Status Banner (Locked vs Verified with Multi-Submission Support) */}
      <div className={`card verification-banner ${isTodayUnlocked ? 'is-unlocked' : 'is-locked'}`}>
        <div className="banner-main">
          <div className={`banner-icon ${isTodayUnlocked ? 'unlocked' : 'locked'}`}>
            {isTodayUnlocked ? <ShieldCheck size={28} /> : <Lock size={28} />}
          </div>
          <div>
            <div className="banner-title-row">
              <h2>
                حالة سجل اليوم ({formatArabicDate(todayKey)}):{' '}
                <span className={isTodayUnlocked ? 'text-emerald' : 'text-amber'}>
                  {isTodayUnlocked
                    ? `مُفعَّل (${todayVerifiedLogs.length} توثيقات منجزة اليوم)`
                    : 'مقفل / غير موثق'}
                </span>
              </h2>
            </div>
            <p className="card-subtitle">
              {isTodayUnlocked
                ? 'تم احتساب هذا اليوم ضمن سلسلة الالتزام، ويمكنك إرسال توثيقات إضافية لمواد وتمارين أخرى لتنظيم أشغالك.'
                : 'قاعدة عدم التفعيل التلقائي: لا يُفتح السجل ولا يُحتسب اليوم في السلسلة عند إنهاء المؤقت؛ يجب إتمام الخطوات وإقرار الذكاء الاصطناعي أولاً.'}
            </p>
          </div>
        </div>

        <div className="banner-actions">
          <span className="ai-mode-pill">
            <Sparkles size={14} />
            {aiSettings.provider === 'server'
              ? 'الوضع: خادم الموقع السحابي (/api/verify-activity)'
              : aiSettings.provider !== 'mock' && aiSettings.apiKey
                ? `الوضع: API (${aiSettings.provider})`
                : 'الوضع: المحقق الذكي المحلي (Mock)'}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowSettings((s) => !s)}
          >
            <Settings size={15} />
            إعدادات الذكاء الاصطناعي
          </button>
        </div>
      </div>

      {/* Optional AI API Configuration Drawer */}
      {showSettings && (
        <form className="card ai-settings-card" onSubmit={handleSaveAISettings}>
          <div className="card-header">
            <h3 className="card-title">إعدادات وحدة الذكاء الاصطناعي (API أو المحاكاة الذكية)</h3>
          </div>
          <p className="card-subtitle">
            يعمل التطبيق افتراضياً بوضع محاكاة ذكي محلي يفحص جودة الشرح ومحتوى الصورة دون الحاجة لمفتاح خارجي. يمكنك ربط مفتاح Gemini أو OpenAI اختيارياً لتحليل سحابي أعمق.
          </p>
          <div className="form-row-3">
            <div className="form-field">
              <label htmlFor="ai-provider">مزود التحقق</label>
              <select
                id="ai-provider"
                value={draftProvider}
                onChange={(e) => {
                  const next = e.target.value as AIProviderMode;
                  setDraftProvider(next);
                  if (next === 'gemini') setDraftModel('gemini-2.5-flash');
                  if (next === 'openai') setDraftModel('gpt-4o-mini');
                }}
              >
                <option value="mock">وضع المحاكاة الذكي (محلي — بدون API)</option>
                <option value="server">خادم الموقع الآمن (/api/verify-activity — للجميع)</option>
                <option value="gemini">Google Gemini Vision API (مفتاح شخصي)</option>
                <option value="openai">OpenAI Vision API (مفتاح شخصي)</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="ai-model">اسم النموذج</label>
              <input
                id="ai-model"
                type="text"
                disabled={draftProvider === 'mock' || draftProvider === 'server'}
                value={draftModel}
                onChange={(e) => setDraftModel(e.target.value)}
                placeholder="gemini-2.5-flash"
              />
            </div>

            <div className="form-field">
              <label htmlFor="ai-key">مفتاح API (يُحفظ محلياً فقط)</label>
              <input
                id="ai-key"
                type="password"
                disabled={draftProvider === 'mock' || draftProvider === 'server'}
                value={draftApiKey}
                onChange={(e) => setDraftApiKey(e.target.value)}
                placeholder={
                  draftProvider === 'server'
                    ? 'يُقرأ تلقائياً من خادم الموقع'
                    : draftProvider === 'mock'
                      ? 'غير مطلوب في الوضع المحلي'
                      : 'أدخل المفتاح هنا...'
                }
              />
            </div>
          </div>
          <div className="settings-actions">
            <button type="submit" className="btn btn-primary btn-sm">
              حفظ الإعدادات
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowSettings(false)}
            >
              إغلاق
            </button>
          </div>
        </form>
      )}

      {/* Always-Available Multi-Submission Verification Form */}
      <form className="card verification-form-card" onSubmit={handleSubmitVerification}>
        <div className="card-header wrap-header">
          <div>
            <h2 className="card-title">
              <PlusCircle size={20} className="icon-emerald" />
              {isTodayUnlocked ? 'إرسال توثيق جديد (عمل أو مادة إضافية)' : 'توثيق إنجاز اليوم بالذكاء الاصطناعي'}
            </h2>
            <p className="card-subtitle">
              حدّد المادة الدراسية لتنظيم أشغالك، ثم أتمّ خطوات الشرح والتصوير لإرسالها. (الوقت المسجل اليوم: <strong>{formatDuration(todayStudyMinutes)}</strong>)
            </p>
          </div>
        </div>

        {lastAcceptedNotice && (
          <div className="session-logged-alert" role="status" style={{ marginBottom: 16, marginTop: 0 }}>
            <CheckCircle2 size={19} />
            <span>{lastAcceptedNotice}</span>
          </div>
        )}

        {/* Subject & Optional Task Selection Bar */}
        <div className="subject-organize-box">
          <div className="form-field">
            <label htmlFor="log-subject-select">
              <BookOpen size={14} style={{ display: 'inline', marginLeft: 5 }} />
              المادة الدراسية (لتنظيم الأشغال)
            </label>
            <select
              id="log-subject-select"
              value={subjectChoice}
              onChange={(e) => {
                setSubjectChoice(e.target.value);
                setSelectedTaskId('');
              }}
            >
              {STANDARD_SUBJECTS.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
              <option value="__custom__">مادة مخصصة...</option>
            </select>
          </div>

          {subjectChoice === '__custom__' && (
            <div className="form-field">
              <label htmlFor="log-custom-subject">اسم المادة المخصصة</label>
              <input
                id="log-custom-subject"
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder="مثال: الإنجليزية أو الفلسفة"
              />
            </div>
          )}

          <div className="form-field">
            <label htmlFor="log-linked-task">ربط بمهمة من القائمة (اختياري)</label>
            <select
              id="log-linked-task"
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
            >
              <option value="">عمل دراسي عام في المادة</option>
              {matchingTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.completed ? 'مكتملة' : 'متبقية'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="steps-3-grid">
          {/* Step 1: Detailed Explanation */}
          <div className="step-box">
            <div className="step-badge-row">
              <span className="step-num">1</span>
              <h3>
                <FileText size={16} />
                شرح دقيق لما تم إنجازه
              </h3>
            </div>
            <p className="step-hint">
              اكتب ملخصاً مفصلاً للدرس الذي راجعته في مادة <strong>{effectiveSubject || 'المختارة'}</strong>، القواعد التي فهمتها، وأرقام التمارين التي حللتها.
            </p>
            <textarea
              rows={7}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="مثال: راجعت اليوم درس مبادئ في المنطق في الرياضيات، وفهمت الفرق بين الاستدلال بالخلف والاستدلال بالترجع، ثم حللت التمارين 3 و 5 و 8 من السلسلة..."
            />
            <div className="text-counters">
              <span className={wordCount >= MIN_EXPLANATION_WORDS ? 'ok' : 'warn'}>
                الكلمات: {wordCount} / {MIN_EXPLANATION_WORDS} على الأقل
              </span>
              <span className={charCount >= MIN_EXPLANATION_CHARS ? 'ok' : 'warn'}>
                الأحرف: {charCount} / {MIN_EXPLANATION_CHARS} على الأقل
              </span>
            </div>
          </div>

          {/* Step 2: Upload & Instant Preview */}
          <div className="step-box">
            <div className="step-badge-row">
              <span className="step-num">2</span>
              <h3>
                <ImageIcon size={16} />
                تصوير ورفع العمل المنجز
              </h3>
            </div>
            <p className="step-hint">
              ارفع صورة واضحة من دفتر المراجعة أو أوراق التمارين المحلولة للتحقق البصري ومطابقة الشرح.
            </p>

            <label
              className={`upload-dropzone ${imagePreviewUrl ? 'has-preview' : ''}`}
              htmlFor="activity-image-upload"
            >
              <input
                id="activity-image-upload"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
              {imagePreviewUrl ? (
                <div className="preview-container">
                  <img src={imagePreviewUrl} alt="معاينة صورة العمل المنجز" />
                  <span className="replace-overlay">
                    <RefreshCw size={15} />
                    تغيير الصورة ({imageFile?.name})
                  </span>
                </div>
              ) : (
                <div className="upload-placeholder">
                  <Upload size={30} className="icon-accent" />
                  <strong>اضغط لرفع صورة أو التقاطها بالكاميرا</strong>
                  <span>يدعم صور JPG, PNG, WEBP من دفتر التمارين</span>
                </div>
              )}
            </label>
          </div>
        </div>

        {/* Step 3: Submit to AI */}
        <div className="step-3-submit-bar">
          <div className="step-badge-row">
            <span className="step-num">3</span>
            <div>
              <strong>الإرسال إلى الذكاء الاصطناعي المدمج</strong>
              <p className="step-hint-inline">
                تُفحص الصورة مع الشرح وتُحفظ في أرشيف «{effectiveSubject || 'المادة'}» عند القبول.
              </p>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-emerald btn-lg"
            disabled={isVerifying}
          >
            <Send size={18} />
            {isVerifying ? 'جارٍ فحص الصورة والشرح بالذكاء الاصطناعي...' : 'إرسال للتحقق والحفظ'}
          </button>
        </div>

        {/* Rejection Feedback */}
        {verificationResult && !verificationResult.verified && (
          <div className="ai-result-panel rejected" role="alert">
            <div className="result-header">
              <AlertTriangle size={20} />
              <div>
                <h4>تم رفض التفعيل — يرجى التعديل وإعادة الإرسال</h4>
                <p>{verificationResult.feedback}</p>
              </div>
            </div>

            {verificationResult.rejectionReasons.length > 0 && (
              <div className="result-list-block">
                <strong>أسباب الرفض المرصودة:</strong>
                <ul>
                  {verificationResult.rejectionReasons.map((reason, i) => (
                    <li key={i}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}

            {verificationResult.improvementTips.length > 0 && (
              <div className="result-list-block">
                <strong>ما يجب تعديله قبل إعادة الإرسال:</strong>
                <ul>
                  {verificationResult.improvementTips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </form>

      {/* Archive of Verified Logs Organized by Subject */}
      <div className="card archive-card">
        <div className="card-header wrap-header">
          <div>
            <h2 className="card-title">
              <CalendarCheck size={20} className="icon-emerald" />
              أرشيف الأعمال والأيام الموثقة ({sortedArchive.length})
            </h2>
            <p className="card-subtitle">
              توثيقاتك المعتمدة بالذكاء الاصطناعي منظمة حسب المادة والتاريخ.
            </p>
          </div>
        </div>

        {archiveSubjects.length > 0 && (
          <div className="subject-filter-bar">
            <span className="filter-label">
              <Filter size={14} />
              تنظيم الأرشيف حسب المادة:
            </span>
            <div className="subject-chips">
              <button
                type="button"
                className={`subject-chip ${archiveSubjectFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setArchiveSubjectFilter('ALL')}
              >
                كل المواد ({verifiedLogs.length})
              </button>
              {archiveSubjects.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  className={`subject-chip ${archiveSubjectFilter === subj ? 'active' : ''}`}
                  onClick={() => setArchiveSubjectFilter(subj)}
                >
                  {subj} ({verifiedLogs.filter((l) => l.subject === subj).length})
                </button>
              ))}
            </div>
          </div>
        )}

        {sortedArchive.length === 0 ? (
          <div className="empty-state">
            <p>الأرشيف فارغ حالياً. وثّق إنجازك الأول اليوم ليبدأ بناء سجلك الموثق وسلسلتك اليومية.</p>
          </div>
        ) : (
          <div className="archive-grid">
            {sortedArchive.map((entry) => (
              <article key={entry.id} className="archive-item">
                <div className="archive-thumb">
                  <img src={entry.imagePreviewDataUrl} alt={`عمل موثق في ${entry.subject}`} />
                  <span className="verified-stamp">
                    <ShieldCheck size={14} />
                    موثق ({entry.aiScore}%)
                  </span>
                  <span className="archive-subject-tag">{entry.subject}</span>
                </div>
                <div className="archive-body">
                  <div className="archive-meta">
                    <strong>{formatArabicDate(entry.dateKey)}</strong>
                    <span className="session-time">{formatArabicTime(entry.verifiedAt)}</span>
                  </div>
                  {entry.taskTitle && (
                    <span className="archive-task-pill">المهمة: {entry.taskTitle}</span>
                  )}
                  <p className="archive-explanation">{entry.explanation}</p>
                  <div className="archive-ai-note">
                    <Sparkles size={13} />
                    <span>{entry.aiFeedback}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
