import { useEffect, useState } from 'react'
import { Account } from '../components/Account'
import { Icon } from '../components/Icon'
import { PeriodicControls } from '../components/PeriodicControls'
import { ReminderControls } from '../components/ReminderControls'
import { TajweedGuide } from '../components/TajweedGuide'
import { backupFileName, exportBackup, importBackup } from '../lib/backup'
import { cloudAvailable } from '../lib/cloud'
import { useQuran } from '../lib/context'
import { mistakes } from '../lib/hifz'
import { arabicDigits } from '../lib/quran'
import { deleteAllTakes, recordingsUsage } from '../lib/recorder'
import { back, navigate } from '../lib/router'
import { readerPrefs, settings, useStore, type Theme } from '../lib/store'
import { widgetAvailable } from '../lib/widget'
import { HijriAdjust } from '../components/HijriAdjust'
import { CONTACT_EMAIL, CONTACT_URL, shareApp } from '../lib/share'
import { LANGUAGES, lang, setLang, t } from '../lib/i18n'
import { SummaryReminderControls } from './Summary'

const THEMES: [Theme, string][] = [
  ['auto', t('تلقائي')],
  ['light', t('فاتح')],
  ['sepia', t('ورقي')],
  ['dark', t('ليلي')],
]

export function SettingsScreen() {
  const q = useQuran()
  const s = useStore(settings)
  const prefs = useStore(readerPrefs)
  const accounts = cloudAvailable()

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">{t('الإعدادات')}</h1>
      </header>
      <main className="content">
        {accounts && <Account />}

        <section className="card settings-section">
          <h2>{t('لغة التطبيق')}</h2>
          <div className="segmented" role="radiogroup" aria-label={t('لغة التطبيق')}>
            {LANGUAGES.map((l) => (
              <button key={l.id} role="radio" aria-checked={lang === l.id} lang={l.id} onClick={() => lang !== l.id && setLang(l.id)}>
                {l.name}
              </button>
            ))}
          </div>
          <p className="muted">{t('تتغير لغة الأزرار والقوائم فقط؛ نص المصحف والأحاديث والأذكار يبقى بالعربية كما هو.')}</p>
        </section>

        <section className="card settings-section">
          <h2>{t('المظهر')}</h2>
          <div className="segmented" role="radiogroup" aria-label={t('المظهر')}>
            {THEMES.map(([id, label]) => (
              <button
                key={id}
                role="radio"
                aria-checked={s.theme === id}
                onClick={() => settings.set((prev) => ({ ...prev, theme: id }))}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="card settings-section">
          <h2>{t('طريقة القراءة')}</h2>
          <div className="segmented" role="radiogroup" aria-label={t('طريقة القراءة')}>
            <button role="radio" aria-checked={!prefs.scroll} onClick={() => readerPrefs.set((p) => ({ ...p, scroll: false }))}>
              {t('تقليب')}</button>
            <button role="radio" aria-checked={prefs.scroll} onClick={() => readerPrefs.set((p) => ({ ...p, scroll: true }))}>
              {t('تمرير')}</button>
          </div>
          <p className="muted">
            {prefs.scroll
              ? t('الصفحات تحت بعضها، تنتقل بينها بالسحب لأعلى، وكل صفحة كاملة بسطورها كما هي.')
              : t('صفحة كاملة على الشاشة، وتقلّب بالسحب يمينًا ويسارًا كالمصحف المطبوع.')}
          </p>
        </section>

        {q.hasLines && (
          <section className="card settings-section">
            <h2>{t('صفحة المصحف')}</h2>
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={prefs.printed}
                onChange={(e) => readerPrefs.set((p) => ({ ...p, printed: e.target.checked }))}
              />
              <span>{t('سطور المصحف المطبوع (١٥ سطرًا)، لتثبيت موضع الآية في الحفظ')}</span>
            </label>
            {!prefs.printed && <p className="muted">{t('السطور الآن حرة، والخط أكبر قليلًا.')}</p>}
          </section>
        )}

        <TajweedSection />

        <section className="card settings-section">
          <h2>{t('الحفظ')}</h2>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={prefs.showMistakes}
              onChange={(e) => readerPrefs.set((p) => ({ ...p, showMistakes: e.target.checked }))}
            />
            <span>{t('تلوين الكلمات التي أخطأت فيها أثناء القراءة العادية')}</span>
          </label>
          <ClearMistakes />
          <ClearRecordings />
        </section>

        <ReminderSection />

        <section className="card settings-section">
          <h2>{t('ملخص القراءة')}</h2>
          <button className="button secondary" onClick={() => navigate('summary?p=week')}>
            <Icon name="calendar" size={18} /> {t('افتح ملخص القراءة')}</button>
          <SummaryReminderControls />
        </section>

        <section className="card settings-section">
          <h2>{t('آية وذكر على شاشة القفل')}</h2>
          <PeriodicControls />
        </section>

        {widgetAvailable() && (
          <section className="card settings-section">
            <h2>{t('ويدجت الشاشة الرئيسية')}</h2>
            <p className="muted">
              {t('اضغط مطولًا على مكان فارغ في الشاشة الرئيسية، واختر «الأدوات» أو «Widgets»، ثم «لوح»: يظهر وردك اليوم وكم بقي منه، وآية اليوم. الضغط على الورد يفتحه من علامة الورد، والضغط على الآية يفتحها في المصحف.')}</p>
          </section>
        )}

        <section className="card settings-section">
          <h2>{t('التلاوات')}</h2>
          <button className="button secondary" onClick={() => navigate('downloads')}>
            <Icon name="download" size={18} /> {t('تحميل السور للاستماع بدون إنترنت')}</button>
        </section>

        <section className="card settings-section">
          <h2>{t('التاريخ الهجري')}</h2>
          <HijriAdjust />
        </section>

        <section className="card settings-section">
          <h2>{t('الصلاة')}</h2>
          <button className="button secondary" onClick={() => navigate('prayer')}>
            <Icon name="clock" size={18} /> {t('المواقيت وطريقة الحساب والتنبيه قبل الصلاة')}</button>
        </section>

        <Backup />

        <ShareAndContact />

        <section className="card settings-section about">
          <h2>{t('عن التطبيق')}</h2>
          <p>
            <strong>{t('لَوْح')}</strong> {t('مصحف مجاني بالكامل، بدون إعلانات، ولا يتتبّعك. كل ما تحفظه من علامات وإعدادات يبقى على جهازك')}{accounts ? t('، إلا إن سجّلت الدخول: فعندها تُحفظ نسخة منه مع بريدك على خادم التطبيق، ويمكنك حذفها في أي وقت.') : t(' فقط.')}
          </p>
          <h3>{t('مصدر النص')}</h3>
          <p>
            {t('نص المصحف بالرسم العثماني من الإصدار الرسمي لمجمع الملك فهد لطباعة المصحف الشريف (المصحف الإلكتروني لرواية حفص، الإصدار ١٨)، دون أي تعديل، وبخط حفص العثماني من المجمع. وقد طوبقت حروف كل آية آليًا مع نسخة أخرى من نص المجمع (موسوعة القرآن الكريم) ومع نص مشروع تنزيل، فتطابقت عدا فروق معروفة في رسم الهمزة وبعض الكلمات الموصولة.')}</p>
          <p>{t('أرقام الصفحات والأجزاء على مصحف المدينة النبوية (٦٠٤ صفحات) من الإصدار نفسه.')}</p>
          <h3>{t('التفسير ومعاني الكلمات')}</h3>
          <p>
            {t('«التفسير الميسر» و«الميسر في غريب القرآن الكريم» من مجمع الملك فهد، عن المكتبة القرآنية الشاملة (QUL) لمنصة ترتيل. أما «المتشابهات» فتُحسب داخل التطبيق من نص المصحف نفسه.')}</p>
          <h3>{t('الأحاديث والأذكار')}</h3>
          <p>
            {t('ما يظهر على شاشة القفل نصوص قصيرة من صحيحي البخاري ومسلم فقط، طوبق كل نص منها آليًا كلمةً كلمة مع متن الكتاب المنسوب إليه، و«متفق عليه» لما وُجد فيهما معًا.')}</p>
          <p>
            {t('الأذكار والأدعية مختارة من «حصن المسلم»، وطوبق كل ذكر منها آليًا كلمةً كلمة مع متن كتاب الحديث المذكور تحته (البخاري، مسلم، أبو داود، الترمذي، ابن ماجه، الأدب المفرد)، وما لم يوجد فيه لم يُضف. والآيات من نص المصحف.')}</p>
          <p>
            {t('صحيحا البخاري ومسلم كاملين من مشروع hadith-api (ملكية عامة)، وطوبق كل حديث منهما آليًا كلمةً كلمة مع نسخة ثانية مستقلة من الكتاب (نسخة المكتبة الشاملة في مشروع OpenITI)، وما اختلف لفظه بين النسختين تُرك.')}
          </p>
          <h3>{t('روايات المصحف الأخرى')}</h3>
          <p>
            {t('روايات ورش وقالون والدوري والسوسي وشعبة والبزي وقنبل من الإصدارات الرسمية لمجمع الملك فهد، بخطوطها، دون أي تعديل، وبشروط المجمع نفسها التي يُستعمل بها نص حفص.')}
          </p>
          <h3>{t('مواقيت الصلاة والقبلة')}</h3>
          <p>
            {t('تُحسب على جهازك دون إنترنت بالمعادلات الفلكية المعروفة (موضع الشمس بطريقة المرصد البحري الأمريكي)، وبزوايا طريقة الحساب التي تختارها كما تنشرها جهتها. والموقع لا يُرسل إلى أي مكان. والتاريخ الهجري بتقويم أم القرى.')}</p>
          <h3>{t('ألوان التجويد')}</h3>
          <p>
            {t('أحكام التجويد من مشروع quran-tajweed (مبني على مصحف التجويد الملون من دار المعرفة)، منقولة حرفًا حرفًا إلى نص المجمع، ومراجَعة آليًا على مجموعة قواعد مستقلة من quran.ws مكتوبة من تحفة الأطفال والمقدمة الجزرية، وكلاهما برخصة CC BY 4.0.')}</p>
          <p className="muted" dir="ltr">
            {q.source.text}. {q.source.meta}.
          </p>
          <p className="muted">{t('الإصدار')}{' '}{__APP_VERSION__}</p>
        </section>
      </main>
    </div>
  )
}

function ShareAndContact() {
  const [message, setMessage] = useState<string | null>(null)
  return (
    <section className="card settings-section">
      <h2>{t('شارك لوح')}</h2>
      <div className="button-row">
        <button
          className="button secondary"
          onClick={async () => {
            const how = await shareApp()
            setMessage(how === 'copied' ? t('نُسخ رابط التطبيق، الصقه لمن تحب.') : how === 'failed' ? t('تعذّرت المشاركة.') : null)
          }}
        >
          <Icon name="share" size={18} /> {t('شارك التطبيق')}</button>
        <a className="button secondary" href={CONTACT_URL}>
          <Icon name="mail" size={18} /> {t('تواصل معنا')}</a>
      </div>
      <p className="muted">
        {t('لأسئلتك واقتراحاتك:')}{' '}<span dir="ltr">{CONTACT_EMAIL}</span>
      </p>
      {message && <p className="notice">{message}</p>}
    </section>
  )
}

function TajweedSection() {
  const prefs = useStore(readerPrefs)
  const [guide, setGuide] = useState(false)
  return (
    <section className="card settings-section">
      <h2>{t('التجويد')}</h2>
      <label className="toggle-row">
        <input
          type="checkbox"
          checked={prefs.tajweed}
          onChange={(e) => readerPrefs.set((p) => ({ ...p, tajweed: e.target.checked, tajweedGuideSeen: true }))}
        />
        <span>{t('تلوين أحكام التجويد في المصحف')}</span>
      </label>
      <button className="button secondary" onClick={() => setGuide(true)}>
        <Icon name="palette" size={18} /> {t('دليل الألوان')}</button>
      {guide && <TajweedGuide onClose={() => setGuide(false)} />}
    </section>
  )
}

function ClearRecordings() {
  const [usage, setUsage] = useState<{ count: number; bytes: number } | null>(null)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    recordingsUsage().then(setUsage, () => {})
  }, [])
  if (!usage?.count) return null
  const mb = arabicDigits(Math.max(0.1, usage.bytes / 1e6).toFixed(1)).replace('.', '٫')
  return confirm ? (
    <div className="button-row">
      <button
        className="button danger"
        onClick={() => deleteAllTakes().then(() => setUsage({ count: 0, bytes: 0 }), () => {})}
      >
        {t('نعم، احذف التسجيلات')}</button>
      <button className="button ghost" onClick={() => setConfirm(false)}>
        {t('تراجع')}</button>
    </div>
  ) : (
    <button className="text-button" onClick={() => setConfirm(true)}>
      <Icon name="trash" size={18} /> {t('حذف تسجيلات «سمّع لنفسك» (')}{arabicDigits(usage.count)} {t('تسجيل،')}{' '}{mb} {t('م.ب)')}</button>
  )
}

function ClearMistakes() {
  const all = useStore(mistakes)
  const [confirm, setConfirm] = useState(false)
  const n = Object.keys(all).length
  if (!n) return null
  return confirm ? (
    <div className="button-row">
      <button className="button danger" onClick={() => mistakes.set({})}>
        {t('نعم، امسح كل الأخطاء')}</button>
      <button className="button ghost" onClick={() => setConfirm(false)}>
        {t('تراجع')}</button>
    </div>
  ) : (
    <button className="text-button" onClick={() => setConfirm(true)}>
      <Icon name="trash" size={18} /> {t('مسح كل الأخطاء المسجّلة (')}{arabicDigits(n)} {t('كلمة)')}</button>
  )
}

function Backup() {
  const [text, setText] = useState('')
  const [message, setMessage] = useState<string | null>(null)

  const save = async () => {
    const json = exportBackup()
    const file = new File([json], backupFileName(), { type: 'application/json' })
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: t('نسخة احتياطية من لوح') })
        return
      }
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return
      // Sharing is not available here: fall back to a download.
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    setText(json)
    setMessage(t('حُفظ الملف. إن لم يظهر، انسخ النص أدناه واحتفظ به.'))
  }

  const restore = (json: string) => {
    try {
      const n = importBackup(json)
      setMessage(t('استُعيدت {0} من البيانات، جارٍ إعادة التحميل…', arabicDigits(n)))
      setTimeout(() => location.reload(), 900)
    } catch {
      setMessage(t('هذا ليس ملف نسخة احتياطية من لوح.'))
    }
  }

  return (
    <section className="card settings-section">
      <h2>{t('النسخ الاحتياطي')}</h2>
      <p className="muted">
        {t('احفظ محفوظك وأخطاءك وختمتك وعلاماتك في ملف، لتنقلها إلى جهاز آخر أو تستعيدها لاحقًا.')}</p>
      <div className="backup-actions">
        <button className="button" onClick={save}>
          {t('حفظ نسخة احتياطية')}</button>
        <label className="button secondary">
          {t('استعادة من ملف')}<input
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) restore(await f.text())
            }}
          />
        </label>
      </div>
      <textarea
        className="backup-text"
        placeholder={t('أو الصق نص النسخة الاحتياطية هنا')}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {text && (
        <div className="backup-actions">
          <button className="button ghost" onClick={() => navigator.clipboard?.writeText(text)}>
            <Icon name="copy" size={18} /> {t('نسخ النص')}</button>
          <button className="button ghost" onClick={() => restore(text)}>
            {t('استعادة من النص')}</button>
        </div>
      )}
      {message && <p className="muted">{message}</p>}
    </section>
  )
}

function ReminderSection() {
  return (
    <section className="card settings-section">
      <h2>{t('التذكير اليومي')}</h2>
      <ReminderControls />
    </section>
  )
}
