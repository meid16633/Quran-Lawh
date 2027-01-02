import { type FormEvent, useEffect, useState } from 'react'
import { CloudError, sendCode } from '../lib/cloud'
import { arabicDigits } from '../lib/quran'
import { createMemoryStore, useStore } from '../lib/store'
import { account, cancelChoice, choose, removeAccount, signIn, signOut, sync } from '../lib/sync'
import { Icon } from './Icon'
import { t, locale } from '../lib/i18n'

const ERRORS: Record<CloudError['kind'], string> = {
  offline: t('لا يوجد اتصال بالإنترنت. حاول مرة أخرى.'),
  limit: t('طلبات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.'),
  code: t('الرمز غير صحيح أو انتهت صلاحيته.'),
  email: t('تعذّر الإرسال إلى هذا البريد. تأكد من كتابته.'),
  'signed-out': t('انتهت جلسة الدخول. سجّل الدخول مرة أخرى.'),
  server: t('تعذّر الاتصال بالخادم. حاول لاحقًا.'),
}
const message = (e: unknown) => ERRORS[e instanceof CloudError ? e.kind : 'server']

const westernDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))

// The code screen survives leaving the app to read the email, and moving between screens.
const waiting = createMemoryStore<{ email: string; sentAt: number } | null>(null)

/** Settings → «حسابك»: optional sign-in by an emailed code, which keeps an online copy of the user's data. */
export function Account() {
  const state = useStore(account)
  const sent = useStore(waiting)
  const [note, setNote] = useState<string | null>(null)

  return (
    <section className="card settings-section account">
      <h2>{t('حسابك')}</h2>
      {state.choose ? (
        <Choose onDone={setNote} />
      ) : state.email ? (
        <SignedIn onNote={setNote} />
      ) : sent ? (
        <CodeForm email={sent.email} sentAt={sent.sentAt} onDone={setNote} />
      ) : (
        <EmailForm expired={state.status === 'error'} />
      )}
      {note && <p className="account-note" role="status">{note}</p>}
    </section>
  )
}

function EmailForm({ expired }: { expired: boolean }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const to = email.trim().toLowerCase()
      await sendCode(to)
      waiting.set({ email: to, sentAt: Date.now() })
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="muted">
        {expired
          ? ERRORS['signed-out']
          : t('سجّل الدخول ببريدك لتُحفظ علامة الورد والختمة والمحفوظ تلقائيًا، وتعود إليك إن حُذف التطبيق أو غيّرت هاتفك. التسجيل اختياري.')}
      </p>
      <input
        className="account-input"
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        dir="ltr"
        required
        placeholder="name@example.com"
        aria-label={t('البريد الإلكتروني')}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      {error && <p className="account-error" role="alert">{error}</p>}
      <button className="button wide" disabled={busy}>
        {busy ? t('جارٍ الإرسال…') : t('أرسل رمز الدخول')}
      </button>
    </form>
  )
}

const RESEND = 60

function CodeForm({ email, sentAt, onDone }: { email: string; sentAt: number; onDone: (note: string | null) => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())
  const wait = Math.max(0, RESEND - Math.floor((now - sentAt) / 1000))

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await signIn(email, code)
      onDone(
        result === 'restored' ? t('عادت بياناتك المحفوظة.') : result === 'saved' ? t('تم الدخول، وحُفظت بياناتك.') : null,
      )
      waiting.set(null)
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  const resend = async () => {
    setError(null)
    try {
      await sendCode(email)
      waiting.set({ email, sentAt: Date.now() })
    } catch (err) {
      setError(message(err))
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="muted">
        {t('أرسلنا رمزًا إلى')}{' '}<bdi dir="ltr">{email}</bdi>{t('. إن لم تجده فابحث في البريد غير المرغوب فيه (Spam).')}</p>
      <input
        className="account-input code"
        name="code"
        autoComplete="one-time-code"
        inputMode="numeric"
        dir="ltr"
        required
        maxLength={10}
        placeholder="••••••"
        aria-label={t('رمز الدخول')}
        value={code}
        onChange={(e) => {
          setError(null)
          setCode(westernDigits(e.target.value).replace(/\D/g, ''))
        }}
      />
      {error && <p className="account-error" role="alert">{error}</p>}
      <button className="button wide" disabled={busy || code.length < 6}>
        {busy ? t('جارٍ الدخول…') : t('دخول')}
      </button>
      <div className="account-links">
        <button type="button" className="text-button" disabled={wait > 0} onClick={resend}>
          {wait > 0 ? t('إعادة الإرسال بعد {0} ث', arabicDigits(wait)) : t('أعد إرسال الرمز')}
        </button>
        <button type="button" className="text-button" onClick={() => waiting.set(null)}>
          {t('تغيير البريد')}</button>
      </div>
    </form>
  )
}

function Choose({ onDone }: { onDone: (note: string | null) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pick = (keep: 'online' | 'device') => async () => {
    setBusy(true)
    setError(null)
    try {
      await choose(keep)
      onDone(keep === 'online' ? t('عادت بياناتك المحفوظة.') : t('حُفظت بيانات هذا الجهاز في حسابك.'))
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }
  return (
    <>
      <p>{t('في حسابك بيانات محفوظة، وعلى هذا الجهاز بيانات أيضًا. أيهما تريد؟')}</p>
      <div className="account-choices">
        <button className="button wide" disabled={busy} onClick={pick('online')}>
          {t('استعد المحفوظ في حسابي')}</button>
        <button className="button secondary wide" disabled={busy} onClick={pick('device')}>
          {t('احتفظ بما على هذا الجهاز')}</button>
        <button className="text-button" disabled={busy} onClick={cancelChoice}>
          {t('إلغاء الدخول')}</button>
      </div>
      <p className="muted">{t('ما لا تختاره يُستبدل، ولا يمكن استرجاعه.')}</p>
      {error && <p className="account-error" role="alert">{error}</p>}
    </>
  )
}

function SignedIn({ onNote }: { onNote: (note: string | null) => void }) {
  const { email, syncedAt, status } = useStore(account)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const when = syncedAt && new Date(syncedAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })

  const act = (work: () => Promise<void>, done: string) => async () => {
    setBusy(true)
    onNote(null)
    try {
      await work()
      onNote(done)
    } catch (err) {
      onNote(message(err))
      setBusy(false)
      setConfirm(false)
    }
  }

  return (
    <>
      <p className="account-who">
        <Icon name="check" size={20} />
        <bdi dir="ltr">{email}</bdi>
      </p>
      <p className="muted">
        {status === 'busy'
          ? t('جارٍ الحفظ…')
          : status === 'offline'
            ? t('لا يوجد اتصال. ستُحفظ بياناتك عند عودة الإنترنت.')
            : status === 'error'
              ? t('تعذّر الحفظ الآن. سيحاول التطبيق مرة أخرى.')
              : t('تُحفظ بياناتك تلقائيًا. آخر حفظ: {0}', when ?? '')}
      </p>
      {confirm ? (
        <>
          <p>{t('سيُحذف حسابك والنسخة المحفوظة فيه نهائيًا. ما على هذا الجهاز يبقى.')}</p>
          <div className="button-row">
            <button className="button danger" disabled={busy} onClick={act(removeAccount, t('حُذف حسابك وبياناتك من الخادم.'))}>
              {t('نعم، احذف حسابي')}</button>
            <button className="button ghost" disabled={busy} onClick={() => setConfirm(false)}>
              {t('تراجع')}</button>
          </div>
        </>
      ) : (
        <>
          <button className="button secondary" disabled={busy || status === 'busy'} onClick={() => void sync()}>
            <Icon name="refresh" size={18} /> {t('احفظ الآن')}</button>
          <div className="account-links">
            <button className="text-button" disabled={busy} onClick={act(signOut, t('خرجت من حسابك. بياناتك باقية على هذا الجهاز.'))}>
              {t('تسجيل الخروج')}</button>
            <button className="text-button danger" disabled={busy} onClick={() => setConfirm(true)}>
              {t('حذف الحساب')}</button>
          </div>
        </>
      )}
    </>
  )
}
