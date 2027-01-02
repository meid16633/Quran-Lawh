import type { IconName } from '../components/Icon'
import { t } from './i18n'

/** Everything the badges are computed from. */
export interface Progress {
  pagesRead: number
  reviews: number
  bestStreak: number
  khatmas: number
  memorizedPages: number
  juzAmmaPages: number
  notes: number
  quizzes: number
  perfectQuizzes: number
  /** Most pages read in one day, one week (Saturday to Friday) and one calendar month. */
  bestDayPages: number
  bestWeekPages: number
  bestMonthPages: number
  /** Weeks (Saturday to Friday) with reading on every day. */
  fullWeeks: number
}

export interface Badge {
  id: string
  title: string
  description: string
  icon: IconName
  target: number
  value: (p: Progress) => number
}

export const BADGES: Badge[] = [
  { id: 'first-page', title: t('البداية'), description: t('اقرأ أول صفحة'), icon: 'book', target: 1, value: (p) => p.pagesRead },
  { id: 'pages-100', title: t('قارئ مثابر'), description: t('اقرأ ١٠٠ صفحة'), icon: 'book', target: 100, value: (p) => p.pagesRead },
  { id: 'pages-604', title: t('بقدر مصحف'), description: t('اقرأ ٦٠٤ صفحات، عدد صفحات المصحف'), icon: 'book', target: 604, value: (p) => p.pagesRead },
  { id: 'pages-1000', title: t('ألف صفحة'), description: t('اقرأ ١٠٠٠ صفحة'), icon: 'book', target: 1000, value: (p) => p.pagesRead },
  { id: 'pages-3000', title: t('رفيق المصحف'), description: t('اقرأ ٣٠٠٠ صفحة (نحو خمس ختمات)'), icon: 'trophy', target: 3000, value: (p) => p.pagesRead },
  { id: 'day-juz', title: t('جزء في يوم'), description: t('اقرأ ٢٠ صفحة في يوم واحد'), icon: 'star', target: 20, value: (p) => p.bestDayPages },
  { id: 'week-full', title: t('أسبوع عامر'), description: t('اقرأ كل يوم من السبت إلى الجمعة'), icon: 'calendar', target: 1, value: (p) => p.fullWeeks },
  { id: 'week-140', title: t('جزء كل يوم'), description: t('اقرأ ١٤٠ صفحة في أسبوع واحد'), icon: 'star', target: 140, value: (p) => p.bestWeekPages },
  { id: 'month-604', title: t('ختمة في شهر'), description: t('اقرأ ٦٠٤ صفحات في شهر واحد'), icon: 'trophy', target: 604, value: (p) => p.bestMonthPages },
  { id: 'khatma-1', title: t('الختمة الأولى'), description: t('أتمّ ختمة كاملة'), icon: 'star', target: 1, value: (p) => p.khatmas },
  { id: 'khatma-3', title: t('ثلاث ختمات'), description: t('أتمّ ثلاث ختمات'), icon: 'star', target: 3, value: (p) => p.khatmas },
  { id: 'streak-7', title: t('أسبوع متواصل'), description: t('٧ أيام متتالية من القراءة أو المراجعة'), icon: 'flame', target: 7, value: (p) => p.bestStreak },
  { id: 'streak-30', title: t('شهر متواصل'), description: t('٣٠ يومًا متتاليًا'), icon: 'flame', target: 30, value: (p) => p.bestStreak },
  { id: 'juz-amma', title: t('حافظ جزء عمّ'), description: t('سجّل صفحات جزء عمّ كلها محفوظة'), icon: 'cap', target: 23, value: (p) => p.juzAmmaPages },
  { id: 'memo-100', title: t('مئة صفحة'), description: t('احفظ ١٠٠ صفحة (نحو خمسة أجزاء)'), icon: 'cap', target: 100, value: (p) => p.memorizedPages },
  { id: 'memo-half', title: t('نصف القرآن'), description: t('احفظ ٣٠٢ صفحة'), icon: 'cap', target: 302, value: (p) => p.memorizedPages },
  { id: 'memo-all', title: t('حامل القرآن'), description: t('احفظ المصحف كاملًا'), icon: 'trophy', target: 604, value: (p) => p.memorizedPages },
  { id: 'reviews-50', title: t('متعاهد'), description: t('أتمّ ٥٠ مراجعة'), icon: 'refresh', target: 50, value: (p) => p.reviews },
  { id: 'quiz-10', title: t('مختبِر'), description: t('أجرِ ١٠ اختبارات'), icon: 'check', target: 10, value: (p) => p.quizzes },
  { id: 'quiz-perfect', title: t('متقن'), description: t('اختبار من ١٠ أسئلة أو أكثر بلا خطأ'), icon: 'trophy', target: 1, value: (p) => p.perfectQuizzes },
  { id: 'notes-10', title: t('متدبّر'), description: t('اكتب ١٠ تدبّرات'), icon: 'pen', target: 10, value: (p) => p.notes },
]

export function earned(p: Progress): string[] {
  return BADGES.filter((b) => b.value(p) >= b.target).map((b) => b.id)
}

/** Longest run of consecutive day numbers. */
export function bestStreak(days: number[]): number {
  const set = new Set(days)
  let best = 0
  for (const d of set) {
    if (set.has(d - 1)) continue
    let n = 1
    while (set.has(d + n)) n++
    best = Math.max(best, n)
  }
  return best
}
