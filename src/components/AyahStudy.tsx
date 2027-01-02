import { useEffect, useState } from 'react'
import { useQuran } from '../lib/context'
import { notes, saveNote } from '../lib/notes'
import { arabicDigits } from '../lib/quran'
import { navigate } from '../lib/router'
import { BOOKS, type Book, type BookKind, TRANSLATIONS } from '../data/books'
import { type Found, loadPassages, loadTranslation, passageFor, splitNotes } from '../lib/content'
import {
  type SimilarData,
  type TafsirData,
  loadSimilar,
  loadTafsir,
  parseGharib,
  sharedWords,
  studyPrefs,
} from '../lib/study'
import { useStore } from '../lib/store'
import { words } from '../lib/words'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { t, locale } from '../lib/i18n'

export type StudyTab = 'tafsir' | 'translation' | 'nuzul' | 'irab' | 'words' | 'similar' | 'note'

/** Tafsir, word meanings, similar ayahs and a personal note for one ayah, with prev/next. */
export function AyahStudy({ index, tab: initialTab, onClose }: { index: number; tab: StudyTab; onClose: () => void }) {
  const q = useQuran()
  const [i, setI] = useState(index)
  const [tab, setTab] = useState<StudyTab>(initialTab)
  const [data, setData] = useState<{ tafsir: TafsirData; similar: SimilarData } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    Promise.all([loadTafsir(), loadSimilar()]).then(
      ([tafsir, similar]) => setData({ tafsir, similar }),
      () => setFailed(true),
    )
  }, [])

  const surah = q.surahs[q.surahOf(i)]
  const similarCount = data?.similar[i]?.length ?? 0

  return (
    <Sheet title={t('{0} • آية {1}', surah.name, arabicDigits(q.ayahNo(i)))} onClose={onClose}>
      <div className="study-ayah">
        <button className="icon-button" aria-label={t('الآية السابقة')} disabled={i === 0} onClick={() => setI(i - 1)}>
          <Icon name="chevronRight" />
        </button>
        <p className="quran-font">
          {q.text[i]} {arabicDigits(q.ayahNo(i))}
        </p>
        <button className="icon-button" aria-label={t('الآية التالية')} disabled={i === q.text.length - 1} onClick={() => setI(i + 1)}>
          <Icon name="chevronLeft" />
        </button>
      </div>

      <div className="chips study-tabs" role="tablist">
        {(
          [
            ['tafsir', t('التفسير')],
            ['translation', t('الترجمة')],
            ['nuzul', t('أسباب النزول')],
            ['irab', t('الإعراب والصرف')],
            ['words', t('المعاني')],
            ['similar', similarCount ? t('المتشابهات ({0})', arabicDigits(similarCount)) : t('المتشابهات')],
            ['note', t('تدبّري')],
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className="chip" onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'note' ? (
        <NoteEditor key={i} ayah={i} />
      ) : tab === 'translation' ? (
        <TranslationView index={i} />
      ) : tab === 'nuzul' || tab === 'irab' ? (
        <BookView kind={tab} index={i} />
      ) : tab === 'tafsir' ? (
        <BookView kind="tafsir" index={i} muyassar={data?.tafsir.muyassar[i]} muyassarFailed={failed} />
      ) : failed ? (
        <p className="muted">{t('تعذّر تحميل البيانات. أعد فتح التطبيق وهو متصل بالإنترنت مرة واحدة.')}</p>
      ) : !data ? (
        <p className="muted">{t('جارٍ التحميل…')}</p>
      ) : tab === 'words' ? (
        <WordMeanings text={data.tafsir.gharib[i]} />
      ) : (
        <SimilarList index={i} list={data.similar[i] ?? []} onGo={onClose} />
      )}
    </Sheet>
  )
}

const KIND_EMPTY: Record<BookKind, string> = {
  tafsir: t('لا يوجد في هذا التفسير كلام على هذه الآية.'),
  nuzul: t('لم يذكر الواحدي لهذه الآية سببًا للنزول. أكثر الآيات نزلت ابتداءً بلا سبب خاص.'),
  irab: t('لم يتكلم هذا الكتاب على إعراب هذه الآية.'),
}

/** A book read on demand: chips to choose it, then its passage on the ayah. Al-Muyassar stays built in. */
function BookView({
  kind,
  index,
  muyassar,
  muyassarFailed,
}: {
  kind: BookKind
  index: number
  muyassar?: string
  muyassarFailed?: boolean
}) {
  const q = useQuran()
  const prefs = useStore(studyPrefs)
  const books = BOOKS.filter((b) => b.kind === kind)
  const chosen = kind === 'tafsir' ? prefs.tafsir : kind === 'irab' ? prefs.irab : books[0].id
  const book = books.find((b) => b.id === chosen)
  const surah = q.surahOf(index) + 1
  const ayah = q.ayahNo(index)
  const choose = (id: string) => studyPrefs.set((p) => ({ ...p, [kind === 'irab' ? 'irab' : 'tafsir']: id }))

  return (
    <div className="study-text">
      {(kind === 'tafsir' || books.length > 1) && (
        <div className="chips compact book-chips" role="radiogroup" aria-label={t('الكتاب')}>
          {kind === 'tafsir' && (
            <button role="radio" aria-checked={chosen === 'muyassar'} className="chip" onClick={() => choose('muyassar')}>
              {t('الميسر')}</button>
          )}
          {books.map((b) => (
            <button key={b.id} role="radio" aria-checked={chosen === b.id} className="chip" onClick={() => choose(b.id)}>
              {b.short}
            </button>
          ))}
        </div>
      )}
      {book ? (
        <Passage key={`${book.id}/${index}`} book={book} surah={surah} ayah={ayah} />
      ) : muyassar !== undefined ? (
        <>
          {muyassar.split(/\n+/).map((p, k) => (
            <p key={k}>{p}</p>
          ))}
          <p className="muted">{t('التفسير الميسر – مجمع الملك فهد لطباعة المصحف الشريف')}</p>
        </>
      ) : (
        <p className="muted">{muyassarFailed ? t('تعذّر تحميل البيانات. أعد فتح التطبيق وهو متصل بالإنترنت مرة واحدة.') : t('جارٍ التحميل…')}</p>
      )}
    </div>
  )
}

function Passage({ book, surah, ayah }: { book: Book; surah: number; ayah: number }) {
  const [found, setFound] = useState<Found | null | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    loadPassages(book, surah).then(
      (ps) => live && setFound(passageFor(ps, ayah, book.full)),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [book, surah, ayah])

  if (failed) return <p className="muted">{t('تعذّر تحميل')}{' '}{book.short}{t('. يحتاج أول فتح لكل سورة اتصالًا بالإنترنت، ثم يبقى على جهازك.')}</p>
  if (found === undefined) return <p className="muted">{t('جارٍ التحميل…')}</p>
  if (found === null) return <p className="muted">{KIND_EMPTY[book.kind]}</p>
  const [a, b, text] = found.passage
  return (
    <>
      {(found.nearest || a !== b) && (
        <p className="passage-range">
          {found.nearest
            ? t('لم يفرد لهذه الآية كلامًا، وهذا ما قبلها: الآية {0}{1}', arabicDigits(a), a !== b ? `–${arabicDigits(b)}` : '')
            : t('الآيات {0}–{1}', arabicDigits(a), arabicDigits(b))}
        </p>
      )}
      {text.split(/\n+/).map((p, k) => (
        <p key={k}>
          {splitNotes(p).map((part, j) =>
            part.note ? (
              <small key={j} className="editor-note">
                {' '}
                ({part.text}){' '}
              </small>
            ) : (
              part.text
            ),
          )}
        </p>
      ))}
      <p className="muted">{book.title}</p>
    </>
  )
}

function TranslationView({ index }: { index: number }) {
  const prefs = useStore(studyPrefs)
  const tr = TRANSLATIONS.find((x) => x.id === prefs.lang) ?? TRANSLATIONS[0]
  const [text, setText] = useState<string[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    setText(null)
    setFailed(false)
    loadTranslation(tr).then(
      (all) => live && setText(all),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [tr])
  return (
    <div className="study-text">
      <div className="chips compact book-chips" role="radiogroup" aria-label={t('اللغة')}>
        {TRANSLATIONS.map((x) => (
          <button
            key={x.id}
            role="radio"
            aria-checked={x.id === tr.id}
            className="chip"
            onClick={() => studyPrefs.set((p) => ({ ...p, lang: x.id }))}
          >
            {x.language}
          </button>
        ))}
      </div>
      {failed ? (
        <p className="muted">{t('تعذّر تحميل الترجمة. يحتاج أول فتح لها اتصالًا بالإنترنت، ثم تبقى على جهازك.')}</p>
      ) : !text ? (
        <p className="muted">{t('جارٍ التحميل…')}</p>
      ) : (
        <p className="translation-text" dir={tr.dir} lang={tr.id}>
          {text[index]}
        </p>
      )}
      <p className="muted">
        {t('ترجمة معاني القرآن إلى')}{' '}{tr.language}: {tr.translator} {t('(من موقع Tanzil). الترجمة بيان للمعنى، وليست قرآنًا.')}</p>
    </div>
  )
}

function WordMeanings({ text }: { text: string }) {
  const meanings = parseGharib(text)
  if (!meanings.length) return <p className="muted">{t('لا توجد في هذه الآية كلمات غريبة تحتاج إلى بيان.')}</p>
  return (
    <>
      <dl className="meanings">
        {meanings.map((m, k) => (
          <div key={k}>
            {m.words && <dt className="quran-font">{m.words}</dt>}
            <dd>{m.meaning}</dd>
          </div>
        ))}
      </dl>
      <p className="muted">{t('الميسر في غريب القرآن الكريم')}</p>
    </>
  )
}

function SimilarList({ index, list, onGo }: { index: number; list: [number, number][]; onGo: () => void }) {
  const q = useQuran()
  if (!list.length) return <p className="muted">{t('لا توجد آيات قريبة اللفظ من هذه الآية.')}</p>
  const base = words(q.text[index])
  return (
    <>
      <p className="muted">{t('الكلمات الملوّنة هي مواضع الاختلاف عن هذه الآية، وهي التي يكثر الخطأ فيها عند الحفظ.')}</p>
      <ul className="similar-list">
        {list.map(([j, score]) => {
          const w = words(q.text[j])
          const shared = sharedWords(base, w)
          return (
            <li key={j}>
              <button
                className="similar-item"
                onClick={() => {
                  onGo()
                  navigate(`read/${q.pageOf(j)}?a=${j}`)
                }}
              >
                <span className="row-sub">
                  {q.surahs[q.surahOf(j)].name} {t('• آية')}{' '}{arabicDigits(q.ayahNo(j))} {t('• تشابه')}{' '}{arabicDigits(score)}{t('٪')}</span>
                <span className="quran-font similar-text">
                  {w.map((x, k) => (
                    <span key={k} className={shared[k] ? undefined : 'diff'}>
                      {x}{' '}
                    </span>
                  ))}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function NoteEditor({ ayah }: { ayah: number }) {
  const all = useStore(notes)
  const [text, setText] = useState(all[ayah]?.text ?? '')
  const saved = (all[ayah]?.text ?? '') === text
  return (
    <div className="note-editor">
      <textarea
        className="note-text"
        placeholder={t('اكتب ما وقع في قلبك من هذه الآية: معنى، أو عبرة، أو دعاء، أو عمل تنوي أن تعمل به…')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => saveNote(ayah, text)}
      />
      <div className="note-actions">
        <button className="button" disabled={saved} onClick={() => saveNote(ayah, text)}>
          {saved && text ? t('محفوظ ✓') : t('حفظ')}
        </button>
        {all[ayah] && (
          <span className="muted">{t('آخر تعديل')}{' '}{new Date(all[ayah].at).toLocaleDateString(locale)}</span>
        )}
      </div>
    </div>
  )
}
