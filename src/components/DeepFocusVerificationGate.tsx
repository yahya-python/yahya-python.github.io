import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  FileText,
  Image as ImageIcon,
  Upload,
  RefreshCw,
  Send,
  AlertTriangle,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { AISettings, StudyTask, VerifiedDayLog } from '../types/domain';
import {
  AIVerificationResult,
  compressImageForArchive,
  MIN_EXPLANATION_CHARS,
  MIN_EXPLANATION_WORDS,
  verifyActivityWithAI,
} from '../services/aiVerification';
import { formatDuration, getLocalDateKey } from '../utils/timeFormat';

interface DeepFocusVerificationGateProps {
  lockedTask: StudyTask;
  elapsedMinutes: number;
  aiSettings: AISettings;
  tabSwitchesDetected: number;
  onBackToStudying: () => void;
  onVerifiedUnlock: (log: VerifiedDayLog, taskId: string) => void;
}

export const DeepFocusVerificationGate: React.FC<DeepFocusVerificationGateProps> = ({
  lockedTask,
  elapsedMinutes,
  aiSettings,
  tabSwitchesDetected,
  onBackToStudying,
  onVerifiedUnlock,
}) => {
  const [explanation, setExplanation] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [result, setResult] = useState<AIVerificationResult | null>(null);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  const wordCount = useMemo(() => {
    const cleaned = explanation.trim().replace(/\s+/g, ' ');
    return cleaned ? cleaned.split(' ').filter((w) => w.length >= 2).length : 0;
  }, [explanation]);

  const charCount = explanation.trim().length;

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setResult({
        verified: false,
        score: 0,
        feedback: 'يرجى رفع صورة صالحة للعمل المنجز.',
        rejectionReasons: ['الملف المختار ليس صورة صالحة (image/*).'],
        improvementTips: ['اختر صورة واضحة لدفتر المراجعة أو أوراق التمارين.'],
        mode: 'mock',
        detectedTopics: [],
      });
      return;
    }
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    setResult(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageFile) {
      setResult({
        verified: false,
        score: 0,
        feedback: 'لا يمكن فك قفل التركيز العميق بدون صورة العمل المنجز.',
        rejectionReasons: ['يجب تصوير ورفع ورقة التمارين أو الدفتر للتحقق.'],
        improvementTips: ['ارفع صورة واضحة ثم أرسل للذكاء الاصطناعي.'],
        mode: 'mock',
        detectedTopics: [],
      });
      return;
    }

    setIsVerifying(true);
    setResult(null);
    try {
      const verification = await verifyActivityWithAI(
        explanation,
        imageFile,
        aiSettings,
        lockedTask.subject
      );
      setResult(verification);

      if (verification.verified) {
        const compressed = await compressImageForArchive(imageFile);
        const log: VerifiedDayLog = {
          id: `log-${Date.now()}`,
          dateKey: getLocalDateKey(),
          subject: lockedTask.subject,
          taskId: lockedTask.id,
          taskTitle: lockedTask.title,
          explanation: explanation.trim(),
          imagePreviewDataUrl: compressed,
          imageFileName: imageFile.name,
          verifiedAt: new Date().toISOString(),
          studyMinutesOnDay: Math.max(elapsedMinutes, 1),
          aiFeedback: verification.feedback,
          aiScore: verification.score,
          aiMode: verification.mode,
        };
        onVerifiedUnlock(log, lockedTask.id);
      }
    } catch (err) {
      setResult({
        verified: false,
        score: 0,
        feedback: 'حدث خطأ أثناء التحقق.',
        rejectionReasons: [err instanceof Error ? err.message : 'خطأ غير متوقع'],
        improvementTips: ['حاول الإرسال مجدداً.'],
        mode: 'mock',
        detectedTopics: [],
      });
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="card deep-focus-gate-card">
      <div className="gate-header">
        <div className="gate-icon">
          <Lock size={26} />
        </div>
        <div>
          <h2>بوابة فك قفل التركيز العميق — التحقق بالذكاء الاصطناعي</h2>
          <p className="card-subtitle">
            تبقى جميع النوافذ والأقسام الأخرى مقفلة حتى يتحقق الذكاء الاصطناعي من إنجازك للمهمة المحددة:
            <strong> «{lockedTask.title}»</strong> ({lockedTask.subject})
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBackToStudying}>
          <ArrowRight size={15} />
          العودة لمؤقت المهمة
        </button>
      </div>

      {tabSwitchesDetected > 0 && (
        <div className="inline-notice">
          <ShieldAlert size={16} />
          <span>
            تم رصد {tabSwitchesDetected} محاولة مغادرة للنافذة أثناء جلسة التركيز العميق.
          </span>
        </div>
      )}

      <div className="gate-task-summary">
        <span>المادة: <strong>{lockedTask.subject}</strong></span>
        <span>المدة التقديرية: <strong>{formatDuration(lockedTask.estimatedMinutes)}</strong></span>
        <span>الوقت المسجل: <strong>{formatDuration(elapsedMinutes)}</strong></span>
      </div>

      <form onSubmit={handleSubmit} className="gate-form">
        <div className="steps-3-grid">
          <div className="step-box">
            <div className="step-badge-row">
              <span className="step-num">1</span>
              <h3>
                <FileText size={16} />
                شرح ما أنجزته في «{lockedTask.title}»
              </h3>
            </div>
            <p className="step-hint">
              لخّص القواعد التي فهمتها، خطوات الحل، أو التمارين التي أتممتها في مادة {lockedTask.subject}.
            </p>
            <textarea
              rows={6}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder={`اكتب شرحاً دقيقاً لما أنجزته في ${lockedTask.title}...`}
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

          <div className="step-box">
            <div className="step-badge-row">
              <span className="step-num">2</span>
              <h3>
                <ImageIcon size={16} />
                صورة الدفتر أو التمارين المحلولة
              </h3>
            </div>
            <p className="step-hint">
              ارفع صورة واضحة لإثبات إنجاز المهمة حتى يتحقق الذكاء الاصطناعي ويفك القفل.
            </p>
            <label
              className={`upload-dropzone ${imagePreviewUrl ? 'has-preview' : ''}`}
              htmlFor="deep-focus-image-upload"
            >
              <input
                id="deep-focus-image-upload"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
              {imagePreviewUrl ? (
                <div className="preview-container">
                  <img src={imagePreviewUrl} alt="معاينة العمل المنجز" />
                  <span className="replace-overlay">
                    <RefreshCw size={15} />
                    تغيير الصورة ({imageFile?.name})
                  </span>
                </div>
              ) : (
                <div className="upload-placeholder">
                  <Upload size={28} className="icon-accent" />
                  <strong>ارفع صورة العمل المنجز</strong>
                  <span>JPG, PNG, WEBP</span>
                </div>
              )}
            </label>
          </div>
        </div>

        <div className="step-3-submit-bar">
          <div className="step-badge-row">
            <span className="step-num">3</span>
            <div>
              <strong>التحقق وإلغاء القفل</strong>
              <p className="step-hint-inline">
                بمجرد قبول الذكاء الاصطناعي، تُعتمد المهمة كمكتملة ويُفتح التطبيق بالكامل.
              </p>
            </div>
          </div>
          <button type="submit" className="btn btn-emerald btn-lg" disabled={isVerifying}>
            {isVerifying ? (
              'جارٍ فحص الإنجاز بالذكاء الاصطناعي...'
            ) : (
              <>
                <Send size={17} />
                تحقق وفك قفل التركيز العميق
              </>
            )}
          </button>
        </div>

        {result && !result.verified && (
          <div className="ai-result-panel rejected" role="alert">
            <div className="result-header">
              <AlertTriangle size={20} />
              <div>
                <h4>لم يُفتح القفل بعد — يرجى تعديل الإرسال</h4>
                <p>{result.feedback}</p>
              </div>
            </div>
            {result.rejectionReasons.length > 0 && (
              <div className="result-list-block">
                <strong>أسباب الرفض:</strong>
                <ul>
                  {result.rejectionReasons.map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            {result.improvementTips.length > 0 && (
              <div className="result-list-block">
                <strong>المطلوب للتعديل:</strong>
                <ul>
                  {result.improvementTips.map((t, idx) => (
                    <li key={idx}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {result && result.verified && (
          <div className="ai-feedback-box accepted">
            <ShieldCheck size={18} />
            <strong>{result.feedback}</strong>
          </div>
        )}
      </form>
    </div>
  );
};
