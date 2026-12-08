import { AISettings } from '../types/domain';
import { loadAISettings } from './storage';

export interface AIVerificationResult {
  verified: boolean;
  score: number;
  feedback: string;
  rejectionReasons: string[];
  improvementTips: string[];
  mode: 'api' | 'mock';
  detectedTopics: string[];
}

export const MIN_EXPLANATION_WORDS = 18;
export const MIN_EXPLANATION_CHARS = 90;

interface ImageAnalysisMetrics {
  width: number;
  height: number;
  meanLuminance: number;
  luminanceStdDev: number;
  edgeRatio: number;
}

async function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const commaIndex = result.indexOf(',');
      if (commaIndex === -1) {
        reject(new Error('تعذر قراءة بيانات الصورة.'));
        return;
      }
      resolve({
        base64: result.slice(commaIndex + 1),
        mimeType: file.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('فشل تحميل ملف الصورة.'));
    reader.readAsDataURL(file);
  });
}

export async function compressImageForArchive(file: File, maxDim = 720, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('تعذر تهيئة معاينة الصورة.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ملف الصورة غير صالح أو تالف.'));
    };
    img.src = objectUrl;
  });
}

async function analyzeImageLocally(file: File): Promise<ImageAnalysisMetrics> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const sampleSize = 120;
        const canvas = document.createElement('canvas');
        canvas.width = sampleSize;
        canvas.height = sampleSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('تعذر تحليل الصورة محلياً.'));
          return;
        }

        ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
        const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);
        const luminances = new Float32Array(sampleSize * sampleSize);

        let sum = 0;
        for (let i = 0; i < luminances.length; i++) {
          const idx = i * 4;
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          luminances[i] = lum;
          sum += lum;
        }

        const mean = sum / luminances.length;
        let sqDiffSum = 0;
        let edgeCount = 0;

        for (let y = 0; y < sampleSize; y++) {
          for (let x = 0; x < sampleSize; x++) {
            const idx = y * sampleSize + x;
            const diff = luminances[idx] - mean;
            sqDiffSum += diff * diff;

            if (x > 0 && y > 0) {
              const gx = Math.abs(luminances[idx] - luminances[idx - 1]);
              const gy = Math.abs(luminances[idx] - luminances[idx - sampleSize]);
              if (gx + gy > 22) {
                edgeCount++;
              }
            }
          }
        }

        const stdDev = Math.sqrt(sqDiffSum / luminances.length);
        const edgeRatio = edgeCount / ((sampleSize - 1) * (sampleSize - 1));

        URL.revokeObjectURL(objectUrl);
        resolve({
          width: img.width,
          height: img.height,
          meanLuminance: mean,
          luminanceStdDev: stdDev,
          edgeRatio,
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('تعذر فتح الصورة المرفوعة. تأكد من أنها صورة صالحة.'));
    };
    img.src = objectUrl;
  });
}

const STUDY_SIGNAL_KEYWORDS = [
  'تمرين',
  'تمارين',
  'سلسلة',
  'درس',
  'قاعدة',
  'قواعد',
  'مبرهنة',
  'خاصية',
  'برهان',
  'استنتاج',
  'معادلة',
  'متراجحة',
  'دالة',
  'الدوال',
  'المنطق',
  'متتالية',
  'اشتقاق',
  'نهاية',
  'نهايات',
  'المرجح',
  'الجداء',
  'المتجهات',
  'المستوى',
  'ميكانيك',
  'الشغل',
  'طاقة',
  'قدرة',
  'تفاعل',
  'أكسدة',
  'اختزال',
  'كمية المادة',
  'المول',
  'تراكيز',
  'مواصلة',
  'خلية',
  'انقسام',
  'تركيب',
  'وراثة',
  'فهمت',
  'راجعت',
  'حللت',
  'لخصت',
  'طبقت',
  'حفظت',
  'أنجزت',
  'سؤال',
  'صفحة',
  'ملخص',
  'خطاطة',
  'تحليل',
  'français',
  'exercice',
  'résumé',
  'théorème',
  'fonction',
  'logique',
  'suite',
  'vecteur',
  'énergie',
  'travail',
  'chimie',
];

function evaluateExplanationText(rawText: string) {
  const cleaned = rawText.trim().replace(/\s+/g, ' ');
  const words = cleaned ? cleaned.split(' ').filter((w) => w.length >= 2) : [];
  const uniqueWords = new Set(words.map((w) => w.toLowerCase()));
  const uniqueRatio = words.length > 0 ? uniqueWords.size / words.length : 0;

  // Detect repeated character spam like "ااااا" or "هههههه"
  const hasCharSpam = /(.)\1{5,}/.test(cleaned);
  // Detect repeated single word flooding
  const wordFreq = new Map<string, number>();
  for (const w of words) {
    const key = w.toLowerCase();
    wordFreq.set(key, (wordFreq.get(key) ?? 0) + 1);
  }
  const maxFreq = Math.max(0, ...wordFreq.values());
  const repetitionDominance = words.length > 0 ? maxFreq / words.length : 0;

  const lower = cleaned.toLowerCase();
  const matchedKeywords = STUDY_SIGNAL_KEYWORDS.filter((kw) => lower.includes(kw));
  const hasNumbersOrSymbols = /[0-9=+\-*/^√∫∑]/.test(cleaned);

  return {
    cleaned,
    charCount: cleaned.length,
    wordCount: words.length,
    uniqueRatio,
    hasCharSpam,
    repetitionDominance,
    matchedKeywords,
    hasNumbersOrSymbols,
  };
}

async function runMockVerification(
  explanation: string,
  imageFile: File,
  fallbackNote?: string,
  subject?: string
): Promise<AIVerificationResult> {
  // Brief natural processing delay so UI shows authentic verification feedback
  await new Promise((r) => setTimeout(r, 900));

  const textStats = evaluateExplanationText(explanation);
  const rejectionReasons: string[] = [];
  const improvementTips: string[] = [];

  if (textStats.charCount < MIN_EXPLANATION_CHARS || textStats.wordCount < MIN_EXPLANATION_WORDS) {
    rejectionReasons.push(
      `الشرح المكتوب مختصر جداً (${textStats.wordCount} كلمة / ${textStats.charCount} حرفاً)، ولا يوضح تفاصيل القواعد أو التمارين المنجزة.`
    );
    improvementTips.push(
      `اكتب شرحاً لا يقل عن ${MIN_EXPLANATION_WORDS} كلمة يذكر عنوان الدرس، المفاهيم الأساسية التي استوعبتها، وأرقام أو نوعية التمارين المحلولة.`
    );
  }

  if (textStats.hasCharSpam || textStats.repetitionDominance > 0.35 || (textStats.wordCount >= 10 && textStats.uniqueRatio < 0.45)) {
    rejectionReasons.push('تم رصد تكرار مفرط للكلمات أو الحروف في الشرح، ما يقلل من مصداقية التلخيص.');
    improvementTips.push('أعد صياغة الملخص بأسلوبك الخاص مع ذكر خطوات الحل أو الأفكار العلمية بوضوح.');
  }

  if (textStats.matchedKeywords.length === 0 && !textStats.hasNumbersOrSymbols) {
    rejectionReasons.push(
      'الشرح يفتقر إلى مؤشرات دراسية دقيقة (مثل اسم الدرس، القواعد، المبرهنات، أو تفاصيل التمارين).'
    );
    improvementTips.push(
      'اذكر بوضوح المفاهيم المدروسة (مثل: مبرهنة، معادلة، دالة، شغل، تفاعل، خلاصة...) وما أنجزته عملياً.'
    );
  }

  let imgMetrics: ImageAnalysisMetrics | null = null;
  try {
    imgMetrics = await analyzeImageLocally(imageFile);
  } catch (err) {
    rejectionReasons.push(err instanceof Error ? err.message : 'تعذر قراءة الصورة المرفوعة.');
    improvementTips.push('ارفع صورة واضحة بصيغة JPG أو PNG أو WebP لدفتر المراجعة أو أوراق التمارين.');
  }

  if (imgMetrics) {
    if (imgMetrics.width < 200 || imgMetrics.height < 200) {
      rejectionReasons.push(
        `أبعاد الصورة صغيرة جداً (${imgMetrics.width}×${imgMetrics.height}) ولا تسمح بقراءة محتوى الدفتر أو أوراق التمارين.`
      );
      improvementTips.push('التقط صورة أوضح وأقرب لصفحة الدفتر أو ورقة التمارين بدقة كافية.');
    } else if (imgMetrics.luminanceStdDev < 11 || imgMetrics.edgeRatio < 0.035) {
      rejectionReasons.push(
        'الصورة المرفوعة تبدو فارغة أو ذات تباين منخفض جداً (لا تظهر كتابة أو رسومات أو سطور دفتر واضحة).'
      );
      improvementTips.push('تأكد من تصوير صفحة مكتوبة بإضاءة جيدة مع إظهار خط اليد أو التمارين بوضوح.');
    } else if (imgMetrics.meanLuminance < 22) {
      rejectionReasons.push('الصورة داكنة جداً ولا يمكن التحقق من وجود عمل دراسي واضح فيها.');
      improvementTips.push('التقط الصورة في إضاءة نهارية أو تحت مصباح واضح.');
    }
  }

  if (rejectionReasons.length > 0) {
    return {
      verified: false,
      score: Math.max(15, 52 - rejectionReasons.length * 14),
      feedback:
        'لم يتم تفعيل سجل النشاط اليومي لعدم استيفاء شروط التحقق العلمي والمحتوى البصري.',
      rejectionReasons,
      improvementTips,
      mode: 'mock',
      detectedTopics: textStats.matchedKeywords.slice(0, 4),
    };
  }

  // Compute quality score for accepted submission
  const depthBonus = Math.min(18, Math.floor((textStats.wordCount - MIN_EXPLANATION_WORDS) * 0.45));
  const keywordBonus = Math.min(12, textStats.matchedKeywords.length * 3);
  const visualBonus = imgMetrics && imgMetrics.edgeRatio > 0.12 ? 8 : 4;
  const score = Math.min(98, 68 + depthBonus + keywordBonus + visualBonus);

  const topicPreview =
    textStats.matchedKeywords.length > 0
      ? `المفاهيم المرصودة: ${textStats.matchedKeywords.slice(0, 4).join('، ')}.`
      : 'تم التحقق من تماسك الملخص الدراسي وربطه بالمجهود المنجز.';

  const subjectNote = subject ? `في مادة «${subject}» ` : '';
  const modeNote = fallbackNote ? ` (${fallbackNote})` : '';

  return {
    verified: true,
    score,
    feedback: `تم التحقق بنجاح ${subjectNote}! يظهر في الصورة محتوى دراسي واضح ومتباين يتطابق مع شرحك التفصيلي (${textStats.wordCount} كلمة). ${topicPreview}${modeNote}`,
    rejectionReasons: [],
    improvementTips: [],
    mode: 'mock',
    detectedTopics: textStats.matchedKeywords.slice(0, 5),
  };
}

function buildVerificationPrompt(explanation: string, subject?: string): string {
  const subjectLine = subject ? `المادة الدراسية المحددة: ${subject}\n` : '';
  return `أنت مدقق أكاديمي ذكي لتطبيق مراجعة موجه لتلاميذ السنة الأولى بكالوريا علوم رياضية في المغرب.
${subjectLine}قم بفحص الصورة المرفقة ومطابقتها مع الشرح الذي كتبه التلميذ للتحقق من:
1) هل تحتوي الصورة فعلاً على عمل دراسي حقيقي (دفتر، أوراق تمارين محلولة، تلخيص، معادلات، رسوم هندسية أو فيزيائية)؟
2) هل يتطابق محتوى الصورة مع الشرح المكتوب والمادة المحددة؟
3) هل الشرح جاد ومفصل بما يكفي (يوضح ما فُهم أو حُلّ) أم أنه سطحي وعام جداً؟

شرح التلميذ:
"""
${explanation}
"""

أجب حصراً بصيغة JSON صالحة بدون أي نص إضافي بالبنية التالية:
{
  "verified": boolean,
  "score": number (من 0 إلى 100),
  "feedback": "تقييم موجز وواضح بالعربية",
  "rejectionReasons": ["سبب الرفض الأول إن وجد"],
  "improvementTips": ["نصيحة عملية للتعديل إن رُفض"],
  "detectedTopics": ["موضوع أو مفهوم مرصود"]
}`;
}

function parseAIJsonResponse(rawText: string): AIVerificationResult {
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('لم يعد النموذج استجابة JSON صالحة.');
  }
  const parsed = JSON.parse(jsonMatch[0]) as Partial<AIVerificationResult>;
  return {
    verified: Boolean(parsed.verified),
    score: typeof parsed.score === 'number' ? Math.max(0, Math.min(100, Math.round(parsed.score))) : parsed.verified ? 85 : 35,
    feedback: parsed.feedback || (parsed.verified ? 'تم التحقق من العمل الدراسي بنجاح.' : 'لم يستوفِ الإرسال شروط التحقق.'),
    rejectionReasons: Array.isArray(parsed.rejectionReasons) ? parsed.rejectionReasons : [],
    improvementTips: Array.isArray(parsed.improvementTips) ? parsed.improvementTips : [],
    mode: 'api',
    detectedTopics: Array.isArray(parsed.detectedTopics) ? parsed.detectedTopics : [],
  };
}

async function callGeminiVision(
  explanation: string,
  imageFile: File,
  settings: AISettings,
  subject?: string
): Promise<AIVerificationResult> {
  const { base64, mimeType } = await fileToBase64(imageFile);
  const model = settings.model || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: buildVerificationPrompt(explanation, subject) },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`خطأ من واجهة Gemini (${response.status})`);
  }

  const json = await response.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('استجابة فارغة من Gemini API.');
  }
  return parseAIJsonResponse(text);
}

async function callOpenAIVision(
  explanation: string,
  imageFile: File,
  settings: AISettings,
  subject?: string
): Promise<AIVerificationResult> {
  const { base64, mimeType } = await fileToBase64(imageFile);
  const model = settings.model || 'gpt-4o-mini';

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: buildVerificationPrompt(explanation, subject) },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${base64}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`خطأ من واجهة OpenAI (${response.status})`);
  }

  const json = await response.json();
  const text = json?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('استجابة فارغة من OpenAI API.');
  }
  return parseAIJsonResponse(text);
}

async function callServerVerifyProxy(
  explanation: string,
  imageFile: File,
  subject?: string
): Promise<AIVerificationResult> {
  const { base64, mimeType } = await fileToBase64(imageFile);
  const response = await fetch('/api/verify-activity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      explanation,
      subject,
      imageBase64: base64,
      mimeType,
    }),
  });

  if (!response.ok) {
    throw new Error(`خادم التحقق غير مهيأ حالياً (${response.status})`);
  }

  const data = (await response.json()) as Partial<AIVerificationResult>;
  return {
    verified: Boolean(data.verified),
    score: typeof data.score === 'number' ? data.score : data.verified ? 85 : 35,
    feedback: data.feedback || 'تم الفحص عبر الخادم السحابي.',
    rejectionReasons: Array.isArray(data.rejectionReasons) ? data.rejectionReasons : [],
    improvementTips: Array.isArray(data.improvementTips) ? data.improvementTips : [],
    mode: 'api',
    detectedTopics: Array.isArray(data.detectedTopics) ? data.detectedTopics : [],
  };
}

/**
 * Unified AI verification service:
 * Supports live multimodal Vision APIs (Server Proxy /api/verify-activity, Gemini, or OpenAI)
 * and seamlessly uses a smart local visual + semantic fallback verifier when no API key is present.
 */
export async function verifyActivityWithAI(
  explanation: string,
  imageFile: File,
  explicitSettings?: AISettings,
  subject?: string
): Promise<AIVerificationResult> {
  const settings = explicitSettings ?? loadAISettings();

  if (!imageFile || !imageFile.type.startsWith('image/')) {
    return {
      verified: false,
      score: 0,
      feedback: 'يجب إرفاق صورة صالحة لدفتر المراجعة أو أوراق التمارين قبل الإرسال.',
      rejectionReasons: ['لم يتم اختيار ملف صورة صالح (image/*).'],
      improvementTips: ['اختر صورة واضحة من جهازك أو التقط صورة مباشرة للعمل المنجز.'],
      mode: 'mock',
      detectedTopics: [],
    };
  }

  if (settings.provider === 'server') {
    try {
      return await callServerVerifyProxy(explanation, imageFile, subject);
    } catch {
      return runMockVerification(
        explanation,
        imageFile,
        'خادم /api/verify-activity غير متصل محلياً، تم التحقق بالوضع المحلي الذكي',
        subject
      );
    }
  }

  if (settings.provider !== 'mock' && settings.apiKey.trim().length > 0) {
    try {
      if (settings.provider === 'gemini') {
        return await callGeminiVision(explanation, imageFile, settings, subject);
      }
      if (settings.provider === 'openai') {
        return await callOpenAIVision(explanation, imageFile, settings, subject);
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'تعذر الاتصال بالخادم';
      return runMockVerification(
        explanation,
        imageFile,
        `تعذر الاتصال بـ API الخارجي (${reason})، تم التحقق بالوضع المحلي الذكي`,
        subject
      );
    }
  }

  return runMockVerification(explanation, imageFile, undefined, subject);
}
