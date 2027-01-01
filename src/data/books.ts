/**
 * The books read on demand from public/content/ (built by scripts/build-content.mjs). Kept free of imports so the
 * build script can read it too.
 */
export type BookKind = 'tafsir' | 'nuzul' | 'irab'

export interface Book {
  id: string
  kind: BookKind
  /** Short name on the chip. */
  short: string
  /** Full title and author, shown under the text. */
  title: string
  /** Edition slug in spa5k/tafsir_api. */
  slug: string
  /** Has text for (nearly) every ayah; books of asbab al-nuzul and i'rab only speak of some. */
  full: boolean
  /** Rough size of the whole book, for the downloads screen (MB, uncompressed). */
  mb: number
}

export const BOOKS: Book[] = [
  {
    id: 'saadi',
    kind: 'tafsir',
    short: 'السعدي',
    title: 'تيسير الكريم الرحمن في تفسير كلام المنان – عبد الرحمن بن ناصر السعدي',
    slug: 'ar-tafseer-al-saddi',
    full: true,
    mb: 5,
  },
  {
    id: 'ibnkathir',
    kind: 'tafsir',
    short: 'ابن كثير',
    title: 'تفسير القرآن العظيم – الحافظ ابن كثير',
    slug: 'ar-tafsir-ibn-kathir',
    full: true,
    mb: 23,
  },
  {
    id: 'baghawi',
    kind: 'tafsir',
    short: 'البغوي',
    title: 'معالم التنزيل – الحسين بن مسعود البغوي',
    slug: 'ar-tafsir-al-baghawi',
    full: true,
    mb: 13,
  },
  {
    id: 'tabari',
    kind: 'tafsir',
    short: 'الطبري',
    title: 'جامع البيان عن تأويل آي القرآن – محمد بن جرير الطبري',
    slug: 'ar-tafsir-al-tabari',
    full: true,
    mb: 35,
  },
  {
    id: 'qurtubi',
    kind: 'tafsir',
    short: 'القرطبي',
    title: 'الجامع لأحكام القرآن – محمد بن أحمد القرطبي',
    slug: 'ar-tafseer-al-qurtubi',
    full: true,
    mb: 30,
  },
  {
    id: 'jalalayn',
    kind: 'tafsir',
    short: 'الجلالين',
    title: 'تفسير الجلالين – جلال الدين المحلي وجلال الدين السيوطي',
    slug: 'ar-tafsir-al-jalalayn',
    full: true,
    mb: 2,
  },
  {
    id: 'wahidi',
    kind: 'nuzul',
    short: 'الواحدي',
    title: 'أسباب النزول – علي بن أحمد الواحدي (نص Quranpedia.net، نسخة 2026-12-25)',
    slug: 'ar-asbab-al-nuzul-al-wahidi',
    full: false,
    mb: 1,
  },
  {
    id: 'ukbari',
    kind: 'irab',
    short: 'العكبري',
    title: 'التبيان في إعراب القرآن – أبو البقاء العكبري (نص Quranpedia.net، نسخة 2026-12-25)',
    slug: 'ar-irab-al-quran-al-ukbari',
    full: false,
    mb: 4,
  },
  {
    id: 'samin',
    kind: 'irab',
    short: 'الدر المصون',
    title: 'الدر المصون في علوم الكتاب المكنون – السمين الحلبي (في الإعراب والصرف واللغة)',
    slug: 'al-dur-al-masun-lil-samin-al-halabi',
    full: false,
    mb: 12,
  },
]

export interface Translation {
  /** Language code, as in quran-json's file names. */
  id: string
  language: string
  translator: string
  /** Writing direction of the language. */
  dir: 'ltr' | 'rtl'
}

/** Translations of the meanings, from Tanzil by way of quran-json (free for non-commercial use, with credit). */
export const TRANSLATIONS: Translation[] = [
  { id: 'en', language: 'الإنجليزية', translator: 'Saheeh International', dir: 'ltr' },
  { id: 'fr', language: 'الفرنسية', translator: 'Muhammad Hamidullah', dir: 'ltr' },
  { id: 'ur', language: 'الأردية', translator: 'ابوالاعلی مودودی', dir: 'rtl' },
  { id: 'tr', language: 'التركية', translator: 'Diyanet İşleri', dir: 'ltr' },
  { id: 'ru', language: 'الروسية', translator: 'Эльмир Кулиев', dir: 'ltr' },
  { id: 'es', language: 'الإسبانية', translator: 'Muhammad Isa García', dir: 'ltr' },
  { id: 'bn', language: 'البنغالية', translator: 'মুহিউদ্দীন খান', dir: 'ltr' },
  { id: 'sv', language: 'السويدية', translator: 'Knut Bernström', dir: 'ltr' },
]
