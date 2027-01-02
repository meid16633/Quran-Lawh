import { Icon } from '../components/Icon'
import { BADGES } from '../lib/achievements'
import { count, daysWord, pagesWord } from '../lib/arabic'
import { quizStats } from '../lib/hifz'
import { badgesEarned, useProgress } from '../lib/progress'
import { arabicDigits } from '../lib/quran'
import { back, navigate } from '../lib/router'
import { useStore } from '../lib/store'
import { t, locale } from '../lib/i18n'

export function Achievements() {
  const p = useProgress()
  const got = useStore(badgesEarned)
  const quiz = useStore(quizStats)
  const unlocked = BADGES.filter((b) => got[b.id]).length

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">{t('إنجازاتي')}</h1>
      </header>
      <main className="content">
        <div className="stats">
          <div className="stat">
            <strong>{arabicDigits(p.pagesRead)}</strong>
            <span>{t('صفحة مقروءة')}</span>
          </div>
          <div className="stat">
            <strong>{arabicDigits(p.reviews)}</strong>
            <span>{t('مراجعة')}</span>
          </div>
          <div className="stat">
            <strong>{arabicDigits(p.khatmas)}</strong>
            <span>{t('ختمة')}</span>
          </div>
        </div>
        <div className="stats">
          <div className="stat">
            <strong className="flame">
              <Icon name="flame" size={18} />
              {arabicDigits(p.bestStreak)}
            </strong>
            <span>{t('أطول سلسلة')}</span>
          </div>
          <div className="stat">
            <strong>{arabicDigits(p.memorizedPages)}</strong>
            <span>{t('صفحة محفوظة')}</span>
          </div>
          <div className="stat">
            <strong>{quiz.answered ? t('{0}٪', arabicDigits(Math.round((quiz.correct / quiz.answered) * 100))) : '—'}</strong>
            <span>{t('دقة الاختبارات')}</span>
          </div>
        </div>

        <button className="card quiz-entry" onClick={() => navigate('summary?p=week')}>
          <Icon name="calendar" size={26} />
          <span className="row-main">
            <span className="mini-title">{t('ملخص القراءة')}</span>
            <span className="mini-sub">{t('صفحات كل يوم والمعدل اليومي، أسبوعيًا وشهريًا')}</span>
          </span>
          <Icon name="chevronLeft" />
        </button>

        <section className="card">
          <div className="section-head">
            <h2>{t('الأوسمة')}</h2>
            <span className="muted">
              {t('{0} من {1}', arabicDigits(unlocked), arabicDigits(BADGES.length))}
            </span>
          </div>
          <ul className="badges">
            {BADGES.map((b) => {
              const value = Math.min(b.value(p), b.target)
              const done = Boolean(got[b.id])
              return (
                <li key={b.id} className={'badge-item' + (done ? ' done' : '')}>
                  <span className="badge-icon">
                    <Icon name={b.icon} size={24} />
                  </span>
                  <span className="row-main">
                    <strong>{b.title}</strong>
                    <span className="row-sub">{b.description}</span>
                    {done ? (
                      <span className="row-sub good">{t('نلته في')}{' '}{new Date(got[b.id]).toLocaleDateString(locale)}</span>
                    ) : (
                      b.target > 1 && (
                        <span className="bar-track" aria-label={t('{0} من {1}', value, b.target)}>
                          <span className="bar-fill" style={{ width: `${(value / b.target) * 100}%` }} />
                        </span>
                      )
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
        <p className="muted center">
          {p.bestStreak ? t('أطول سلسلة لك {0}، ', count(p.bestStreak, daysWord)) : ''}
          {p.pagesRead ? t('وقرأت {0}.', count(p.pagesRead, pagesWord)) : t('ابدأ القراءة لتظهر إحصاءاتك هنا.')}
        </p>
      </main>
    </div>
  )
}
