import { useState } from 'react'
import { Icon, type IconName } from '../components/Icon'
import { HijriAdjust } from '../components/HijriAdjust'
import { TabLayout } from '../components/TabLayout'
import { TopBar } from '../components/TopBar'
import { categoryById } from '../data/duas'
import { adhkarState, doneToday, listFor, whenNow } from '../lib/adhkar'
import { count, pagesWord } from '../lib/arabic'
import { dayNumber } from '../lib/dates'
import { countsNow, doneOf, duaCounts, periodOf } from '../lib/duas'
import { hijri } from '../lib/hijri'
import { khatma, memorized } from '../lib/hifz'
import { khatmaStatus } from '../lib/khatma'
import { FARD, PRAYER_NAMES, clock, remaining } from '../lib/prayer'
import { arabicDigits } from '../lib/quran'
import { navigate } from '../lib/router'
import { isDue } from '../lib/srs'
import { useStore } from '../lib/store'
import { prayerPeriod, usePrayerTimes } from '../lib/useNow'
import { t, locale } from '../lib/i18n'

interface Item {
  id: string
  icon: IconName
  title: string
  status: string
  done: boolean
  to: string
}

/** The day's worship on one page: the date, the prayers, and what is done of the adhkar, the wird and the review. */
export function Today() {
  const { times, now } = usePrayerTimes()
  const h = hijri(now)
  const [adjusting, setAdjusting] = useState(false)
  const adhkar = useStore(adhkarState)
  const counts = useStore(duaCounts)
  const plan = useStore(khatma)
  const memo = useStore(memorized)
  const today = dayNumber(now)

  const daily = (when: 'morning' | 'evening') => {
    const total = listFor(when).length
    const done = doneToday(adhkar, when, now)
    return {
      done: done === total,
      status: done === total ? t('أتممتها') : done ? t('{0} من {1}', arabicDigits(done), arabicDigits(total)) : t('لم تبدأ'),
    }
  }
  const more = (id: 'sleep' | 'salah' | 'awrad') => {
    const items = categoryById(id)!.sections.flatMap((s) => s.items)
    const done = doneOf(items, countsNow(counts, id, periodOf(id, now, prayerPeriod(times))))
    return {
      done: done === items.length,
      status:
        done === items.length ? t('أتممتها') : done ? t('{0} من {1}', arabicDigits(done), arabicDigits(items.length)) : t('لم تبدأ'),
    }
  }
  const wird = plan ? khatmaStatus(plan, today) : null
  const due = Object.values(memo).filter((c) => isDue(c, today)).length
  const evening = whenNow(now) === 'evening'

  const items: Item[] = [
    { id: 'morning', icon: 'sun', title: t('أذكار الصباح'), ...daily('morning'), to: 'adhkar/morning' },
    {
      id: 'salah',
      icon: 'mosque',
      title: times ? t('أذكار بعد صلاة {0}', PRAYER_NAMES[times.current.id]) : t('أذكار بعد الصلاة'),
      ...more('salah'),
      to: 'adhkar/salah',
    },
    {
      id: 'wird',
      icon: 'book',
      title: t('ورد القرآن'),
      done: !!wird && (wird.doneToday || wird.finished),
      status: !wird
        ? t('خطط لختمتك')
        : wird.finished
          ? t('ختمت، ما شاء الله')
          : wird.doneToday
            ? t('أتممته')
            : t('المتبقي {0}', count(wird.to - wird.from + 1, pagesWord)),
      to: 'wird',
    },
    {
      id: 'review',
      icon: 'cap',
      title: t('مراجعة المحفوظ'),
      done: Object.keys(memo).length > 0 && due === 0,
      status: Object.keys(memo).length === 0 ? t('سجّل ما تحفظه') : due === 0 ? t('لا شيء اليوم') : count(due, pagesWord),
      to: 'hifz',
    },
    { id: 'evening', icon: 'moon', title: t('أذكار المساء'), ...daily('evening'), to: 'adhkar/evening' },
    { id: 'awrad', icon: 'beads', title: t('الأوراد'), ...more('awrad'), to: 'adhkar/awrad' },
    { id: 'sleep', icon: 'bed', title: t('أذكار النوم'), ...more('sleep'), to: 'adhkar/sleep' },
  ]
  // The evening's list first once the evening has come.
  if (evening) items.push(...items.splice(0, 1))
  const doneCount = items.filter((i) => i.done).length

  return (
    <TabLayout tab="today">
      <TopBar>
        <span className="logo">{t('اليوم')}</span>
      </TopBar>
      <main className="content">
        <section className="card today-date">
          <button className="hijri-big" onClick={() => setAdjusting((a) => !a)} aria-expanded={adjusting}>
            {h ? h.text : now.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}
          </button>
          <span className="muted">
            {now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
          {adjusting && h && <HijriAdjust />}
        </section>

        <button className="card prayer-card" onClick={() => navigate('prayer')}>
          {times ? (
            <>
              <span className="prayer-card-head">
                <Icon name="clock" size={20} />
                <span>
                  {PRAYER_NAMES[times.next.id]} {t('بعد')}{' '}{remaining(times.next.at.getTime() - now.getTime())}
                </span>
                <Icon name="chevronLeft" size={18} />
              </span>
              <span className="prayer-strip">
                {FARD.map((id) => (
                  <span key={id} className={'prayer-cell' + (id === times.next.id ? ' next' : '')}>
                    <span>{PRAYER_NAMES[id]}</span>
                    <b>{clock(times.today[id])}</b>
                  </span>
                ))}
              </span>
            </>
          ) : (
            <span className="prayer-card-head">
              <Icon name="clock" size={20} />
              <span>{t('مواقيت الصلاة والعدّاد')}</span>
              <span className="text-button">{t('حدّد مكانك')}</span>
            </span>
          )}
        </button>

        <section className="card worship">
          <div className="worship-head">
            <span className="card-title small">{t('عبادات اليوم')}</span>
            <span className="muted">
              {t('{0} من {1}', arabicDigits(doneCount), arabicDigits(items.length))}
            </span>
          </div>
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${(doneCount / items.length) * 100}%` }} />
          </span>
          <ul className="list worship-list">
            {items.map((i) => (
              <li key={i.id}>
                <button className={'row' + (i.done ? ' done' : '')} onClick={() => navigate(i.to)}>
                  <span className="cat-icon">
                    <Icon name={i.done ? 'check' : i.icon} />
                  </span>
                  <span className="row-main">
                    <span className="row-title">{i.title}</span>
                    <span className="row-sub">{i.status}</span>
                  </span>
                  <Icon name="chevronLeft" size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <div className="today">
          <button className="card mini" onClick={() => navigate('qibla')}>
            <Icon name="kaaba" />
            <span className="mini-title">{t('القبلة')}</span>
            <span className="mini-sub">{t('بالبوصلة')}</span>
          </button>
          <button className="card mini" onClick={() => navigate('adhkar')}>
            <Icon name="hands" />
            <span className="mini-title">{t('الأذكار والأدعية')}</span>
            <span className="mini-sub">{t('بحث ومفضلة')}</span>
          </button>
          <button className="card mini" onClick={() => navigate('hadith')}>
            <Icon name="quote" />
            <span className="mini-title">{t('كتب الحديث')}</span>
            <span className="mini-sub">{t('البخاري ومسلم والأربعون النووية')}</span>
          </button>
          <button className="card mini" onClick={() => navigate('editions')}>
            <Icon name="book" />
            <span className="mini-title">{t('روايات المصحف')}</span>
            <span className="mini-sub">{t('ورش وقالون والدوري وغيرها')}</span>
          </button>
          <button className="card mini" onClick={() => navigate('playlist')}>
            <Icon name="playlist" />
            <span className="mini-title">{t('قائمة التشغيل')}</span>
            <span className="mini-sub">{t('سور متتالية بقرّائك')}</span>
          </button>
        </div>
      </main>
    </TabLayout>
  )
}
