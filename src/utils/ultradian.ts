import { formatDuration } from './timeFormat';

export const MIN_STUDY_MINUTES = 15;
export const MAX_STUDY_MINUTES = 24 * 60; // 24 hours

export type StudyCyclePhaseType = 'focus' | 'short_break' | 'major_break';

export interface StudyCycleStep {
  id: string;
  cycleNumber: number;
  type: StudyCyclePhaseType;
  label: string;
  durationMinutes: number;
  reason: string;
}

export interface ScientificBreakPlan {
  totalStudyMinutes: number;
  totalBreakMinutes: number;
  primaryBreakLabel: string;
  category: 'short' | 'moderate' | 'ultradian_single' | 'extended';
  scientificTitle: string;
  scientificExplanation: string;
  cycles: StudyCycleStep[];
}

export interface ClampedDuration {
  hours: number;
  minutes: number;
  totalMinutes: number;
  wasClamped: boolean;
  notice?: string;
}

export function clampStudyDuration(rawHours: number, rawMinutes: number): ClampedDuration {
  const safeHours = Number.isFinite(rawHours) ? Math.max(0, Math.min(24, Math.floor(rawHours))) : 0;
  const safeMinutes = Number.isFinite(rawMinutes)
    ? Math.max(0, Math.min(59, Math.floor(rawMinutes)))
    : 0;

  let total = safeHours * 60 + safeMinutes;
  let wasClamped = false;
  let notice: string | undefined;

  if (total < MIN_STUDY_MINUTES) {
    total = MIN_STUDY_MINUTES;
    wasClamped = true;
    notice = `تم ضبط المدة على الحد الأدنى المسموح به علمياً (${formatDuration(MIN_STUDY_MINUTES)}).`;
  } else if (total > MAX_STUDY_MINUTES) {
    total = MAX_STUDY_MINUTES;
    wasClamped = true;
    notice = `تم ضبط المدة على الحد الأقصى المسموح به (${formatDuration(MAX_STUDY_MINUTES)}).`;
  }

  return {
    hours: Math.floor(total / 60),
    minutes: total % 60,
    totalMinutes: total,
    wasClamped,
    notice,
  };
}

export const QUICK_STUDY_PRESETS: Array<{ label: string; minutes: number }> = [
  { label: formatDuration(15), minutes: 15 },
  { label: formatDuration(45), minutes: 45 },
  { label: formatDuration(90), minutes: 90 },
  { label: formatDuration(180), minutes: 180 },
  { label: formatDuration(360), minutes: 360 },
];

export function calculateScientificPlan(rawTotalMinutes: number): ScientificBreakPlan {
  const total = Math.max(MIN_STUDY_MINUTES, Math.min(MAX_STUDY_MINUTES, Math.round(rawTotalMinutes)));

  // 1. 15 min to 25 min -> 5 min break
  if (total <= 25) {
    const breakMin = 5;
    return {
      totalStudyMinutes: total,
      totalBreakMinutes: breakMin,
      primaryBreakLabel: formatDuration(breakMin),
      category: 'short',
      scientificTitle: 'راحة تنشيط سريع (دفعة انتباه قصيرة)',
      scientificExplanation:
        'في الجلسات القصيرة (من 15 دقيقة إلى 25 دقيقة)، تكفي راحة مدتها 5 دقائق لتجديد الانتباه البصري والذهني وإراحة العينين دون أن تفقد الزخم المعرفي أو تنقطع عن تسلسل الفكرة.',
      cycles: [
        {
          id: 'focus-1',
          cycleNumber: 1,
          type: 'focus',
          label: 'جلسة تركيز مركزة',
          durationMinutes: total,
          reason: 'بناء زخم سريع للدخول في حل التمارين أو المراجعة الأولية.',
        },
        {
          id: 'break-1',
          cycleNumber: 1,
          type: 'short_break',
          label: 'راحة قصيرة',
          durationMinutes: breakMin,
          reason: 'تجديد الانتباه دون فقدان الزخم.',
        },
      ],
    };
  }

  // 2. 26 min to 50 min -> 10 min break
  if (total <= 50) {
    const breakMin = 10;
    return {
      totalStudyMinutes: total,
      totalBreakMinutes: breakMin,
      primaryBreakLabel: formatDuration(breakMin),
      category: 'moderate',
      scientificTitle: 'راحة إعادة شحن الذاكرة العاملة',
      scientificExplanation:
        'عند المراجعة لمدة تتراوح بين 26 دقيقة و 50 دقيقة، تتراكم المعلومات في الذاكرة العاملة؛ وتمنحك راحة 10 دقائق فرصة لتصفية التداخل المعرفي وإعادة شحن التركيز قبل المرحلة التالية.',
      cycles: [
        {
          id: 'focus-1',
          cycleNumber: 1,
          type: 'focus',
          label: 'جلسة تركيز متوسطة',
          durationMinutes: total,
          reason: 'تعميق الفهم وتثبيت القواعد الأساسية في المادة.',
        },
        {
          id: 'break-1',
          cycleNumber: 1,
          type: 'short_break',
          label: 'راحة إعادة شحن',
          durationMinutes: breakMin,
          reason: 'إعادة شحن الذاكرة العاملة.',
        },
      ],
    };
  }

  // 3. 51 min to 1h 30m (90 min) -> 15 to 20 min recovery break
  if (total <= 90) {
    const breakMin = total >= 71 ? 20 : 15;
    return {
      totalStudyMinutes: total,
      totalBreakMinutes: breakMin,
      primaryBreakLabel: `${formatDuration(15)} إلى ${formatDuration(20)} (المحسوبة: ${formatDuration(breakMin)})`,
      category: 'ultradian_single',
      scientificTitle: 'راحة استشفاء الإيقاع اليوماوي الفائق (Ultradian)',
      scientificExplanation:
        'تبلغ ذروة التركيز الذهني المستمر لدى الإنسان نحو 1 ساعة و 30 دقيقة وفق أبحاث الإيقاع اليوماوي الفائق (Ultradian Rhythm). توفر راحة الاستشفاء (15 دقيقة إلى 20 دقيقة) وقتاً كافياً لخفض التشبع المعرفي وتثبيت المعلومات في الذاكرة طويلة المدى.',
      cycles: [
        {
          id: 'focus-1',
          cycleNumber: 1,
          type: 'focus',
          label: 'دورة تركيز يوماوية فائقة',
          durationMinutes: total,
          reason: 'استثمار ذروة التركيز العصبي في المسائل العميقة والبرهان.',
        },
        {
          id: 'break-1',
          cycleNumber: 1,
          type: 'short_break',
          label: 'راحة استشفاء معرفي',
          durationMinutes: breakMin,
          reason: 'مواكبة نهاية دورة الإيقاع اليوماوي الفائق لتقليل التشبع المعرفي.',
        },
      ],
    };
  }

  // 4. Extended sessions (> 1h 30m up to 24h)
  // Split into focus cycles of 1h to 1h 30m (60-90 min).
  const focusDurations: number[] = [];
  if (total < 120) {
    // 91..119 min: 1h first cycle + remaining wrap-up cycle
    focusDurations.push(60, total - 60);
  } else {
    // For total >= 120, N = ceil(total / 90) always produces cycles strictly within [60, 90] min
    const numCycles = Math.ceil(total / 90);
    const base = Math.floor(total / numCycles);
    const remainder = total % numCycles;
    for (let i = 0; i < numCycles; i++) {
      focusDurations.push(base + (i < remainder ? 1 : 0));
    }
  }

  const majorBreakMinutes = total >= 360 ? 40 : total >= 240 ? 35 : 30;
  const cycles: StudyCycleStep[] = [];
  let cumulativeSinceMajor = 0;
  let totalBreakMinutes = 0;

  focusDurations.forEach((duration, idx) => {
    const cycleNumber = idx + 1;
    cycles.push({
      id: `focus-${cycleNumber}`,
      cycleNumber,
      type: 'focus',
      label: `دورة التركيز ${cycleNumber}`,
      durationMinutes: duration,
      reason:
        duration >= 60
          ? 'دورة عمل عميق ضمن النطاق العلمي (1 ساعة إلى 1 ساعة و 30 دقيقة).'
          : 'دورة ختامية لاستكمال المدة المحددة ومراجعة الخلاصات.',
    });

    cumulativeSinceMajor += duration;
    const isLastCycle = idx === focusDurations.length - 1;

    if (!isLastCycle) {
      // Insert major break every ~3 to 4 hours (or >= 165 min cumulative when more cycles remain)
      const needsMajorBreak = cumulativeSinceMajor >= 165;
      if (needsMajorBreak) {
        totalBreakMinutes += majorBreakMinutes;
        cycles.push({
          id: `break-${cycleNumber}`,
          cycleNumber,
          type: 'major_break',
          label: `راحة رئيسية (بعد ${formatDuration(cumulativeSinceMajor)} دراسة)`,
          durationMinutes: majorBreakMinutes,
          reason:
            'تُدرج كل 3 ساعات إلى 4 ساعات لتناول الطعام أو المشي أو قيلولة قصيرة لاستعادة الطاقة العصبية.',
        });
        cumulativeSinceMajor = 0;
      } else {
        const shortBreak = 15;
        totalBreakMinutes += shortBreak;
        cycles.push({
          id: `break-${cycleNumber}`,
          cycleNumber,
          type: 'short_break',
          label: `راحة بينية قصيرة`,
          durationMinutes: shortBreak,
          reason: 'فصل ذهني بين دورتين متتاليتين (15 دقيقة) للحفاظ على جودة الاستيعاب.',
        });
      }
    } else if (cumulativeSinceMajor >= 180) {
      // Final recovery recommendation at end of 3h+ block
      totalBreakMinutes += majorBreakMinutes;
      cycles.push({
        id: `break-final-${cycleNumber}`,
        cycleNumber,
        type: 'major_break',
        label: 'راحة استشفاء رئيسية ختامية',
        durationMinutes: majorBreakMinutes,
        reason: 'استشفاء كامل بعد إتمام كتلة مراجعة تتجاوز 3 ساعات لتثبيت الحفظ والفهم.',
      });
    } else {
      const finalShortBreak = 15;
      totalBreakMinutes += finalShortBreak;
      cycles.push({
        id: `break-final-${cycleNumber}`,
        cycleNumber,
        type: 'short_break',
        label: 'راحة ختامية',
        durationMinutes: finalShortBreak,
        reason: 'تهدئة الحمل المعرفي بعد إنهاء الدورة الأخيرة.',
      });
    }
  });

  return {
    totalStudyMinutes: total,
    totalBreakMinutes,
    primaryBreakLabel: formatDuration(totalBreakMinutes),
    category: 'extended',
    scientificTitle: `تقسيم علمي ذكي (${focusDurations.length} دورات تركيز)`,
    scientificExplanation: `نظراً لتجاوز الجلسة 1 ساعة و 30 دقيقة، تم تقسيم ${formatDuration(total)} تلقائياً إلى ${focusDurations.length} دورات متوازنة تتخللها فترات راحة قصيرة (15 دقيقة) وراحات رئيسية (30 دقيقة إلى 45 دقيقة كل 3 ساعات إلى 4 ساعات) لمنع الإرهاق المعرفي والحفاظ على أعلى مردودية ذهنية.`,
    cycles,
  };
}
