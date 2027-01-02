import { useEffect, useState } from 'react'
import { BADGES, earned } from './lib/achievements'
import { badgesEarned, currentProgress, watchedStores } from './lib/progress'
import { QuranContext } from './lib/context'
import { activity, khatma, wirdMark } from './lib/hifz'
import { applyPeriodic, periodic, periodicAvailable } from './lib/periodic'
import { loadQuran, type Quran } from './lib/quran'
import { lastDirection, navigate, useRoute } from './lib/router'
import { lastRead, settings, useStore } from './lib/store'
import { startSync } from './lib/sync'
import { checkForUpdate } from './lib/update'
import { alertsAvailable, applyPrayerAlerts, prayerAlerts } from './lib/prayerAlerts'
import { prayerPrefs } from './lib/prayerPrefs'
import { syncWidget, widgetAvailable } from './lib/widget'
import { Achievements } from './screens/Achievements'
import { Adhkar, AdhkarHub, DuaList } from './screens/Adhkar'
import { Prayer } from './screens/Prayer'
import { Qibla } from './screens/Qibla'
import { Today } from './screens/Today'
import { Downloads } from './screens/Downloads'
import { EditionList, EditionReader } from './screens/Editions'
import { Playlist } from './screens/Playlist'
import { HadithBookScreen, HadithLibrary, HadithList, HadithPage, KitabScreen } from './screens/Hadith'
import { Hifz } from './screens/Hifz'
import { Home } from './screens/Home'
import { Quiz } from './screens/Quiz'
import { Reader } from './screens/Reader'
import { Wird } from './screens/Wird'
import { Search } from './screens/Search'
import { Summary } from './screens/Summary'
import { dayNumber } from './lib/dates'
import {
  applySummaryReminder,
  dueSummaries,
  markSeen,
  summaryNotificationsAvailable,
  summaryReminder,
  summarySeen,
} from './lib/summary'
import { SettingsScreen } from './screens/Settings'
import { t } from './lib/i18n'

export function App() {
  const [quran, setQuran] = useState<Quran | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { theme } = useStore(settings)
  const route = useRoute()

  useEffect(() => {
    loadQuran().then(setQuran, (e: Error) => setError(e.message))
  }, [])

  // The user's online copy, when signed in.
  useEffect(startSync, [])

  // Android: look for a newer APK when the app opens or comes back.
  useEffect(() => {
    void checkForUpdate()
    const onVisible = () => document.visibilityState === 'visible' && void checkForUpdate()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // Celebrate newly earned badges, whatever screen earned them.
  const [celebrate, setCelebrate] = useState<string | null>(null)
  useEffect(() => {
    const check = () => {
      const have = badgesEarned.get()
      const fresh = earned(currentProgress()).filter((id) => !have[id])
      if (!fresh.length) return
      const now = Date.now()
      badgesEarned.set({ ...have, ...Object.fromEntries(fresh.map((id) => [id, now])) })
      const first = BADGES.find((b) => b.id === fresh[0])!
      setCelebrate(fresh.length === 1 ? t('وسام جديد: {0}', first.title) : t('أوسمة جديدة: {0}', fresh.length))
      setTimeout(() => setCelebrate(null), 3500)
    }
    check()
    const unsubscribe = watchedStores.map((s) => s.subscribe(check))
    return () => unsubscribe.forEach((u) => u())
  }, [])

  // Android: keep the periodic reminders topped up whenever the app comes to the foreground, and open the mushaf on
  // the ayah of a reminder that was tapped.
  useEffect(() => {
    if (!quran || !periodicAvailable()) return
    const refresh = () => {
      if (periodic.get().enabled) void applyPeriodic(quran, periodic.get())
    }
    refresh()
    const handles = Promise.all([
      import('@capacitor/app').then(({ App: CapApp }) => CapApp.addListener('resume', refresh)),
      import('@capacitor/local-notifications').then(({ LocalNotifications }) =>
        LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
          const ayah = notification.extra?.ayah
          const summary = notification.extra?.summary
          if (typeof ayah === 'number') navigate(`read/${quran.pageOf(ayah)}?a=${ayah}`)
          else if (summary === 'week' || summary === 'month') navigate(`summary?p=${summary}`)
        }),
      ),
    ])
    return () => {
      void handles.then((hs) => hs.forEach((h) => void h.remove()))
    }
  }, [quran])

  // The summary of the week (Saturday to Friday) or month that just ended, the first time the app is opened after it.
  // Only when the app opens on its home screen, so a link to a page or a notification is not pushed aside.
  useEffect(() => {
    if (!quran) return
    const today = dayNumber()
    const due = dueSummaries(activity.get(), summarySeen.get(), today)
    if (!due.length) return
    const [screen] = location.hash.replace(/^#\/?/, '').split(/[/?]/)
    if (screen) return
    markSeen(due, today)
    navigate(`summary?p=${due[0]}`)
  }, [quran])

  // Android: keep the summary notifications (Saturday and the first of the month) scheduled ahead.
  useEffect(() => {
    if (!summaryNotificationsAvailable()) return
    const refresh = () => {
      if (summaryReminder.get().enabled) void applySummaryReminder(summaryReminder.get())
    }
    refresh()
    const handle = import('@capacitor/app').then(({ App: CapApp }) => CapApp.addListener('resume', refresh))
    return () => void handle.then((h) => h.remove())
  }, [])

  // Android: keep the alerts before each prayer a week ahead, and follow a change of place or method.
  useEffect(() => {
    if (!alertsAvailable()) return
    const refresh = () => {
      if (prayerAlerts.get().enabled) void applyPrayerAlerts(prayerPrefs.get(), prayerAlerts.get())
    }
    refresh()
    const unsubscribe = prayerPrefs.subscribe(refresh)
    const handle = import('@capacitor/app').then(({ App: CapApp }) => CapApp.addListener('resume', refresh))
    return () => {
      unsubscribe()
      void handle.then((h) => h.remove())
    }
  }, [])

  // Android home-screen widget: keep its texts current, and follow its links (lawh://wird, lawh://ayah/<index>).
  useEffect(() => {
    if (!quran || !widgetAvailable()) return
    const sync = () => void syncWidget(quran).catch(() => {})
    sync()
    const unsubscribe = [khatma.subscribe(sync), wirdMark.subscribe(sync)]
    const open = (url: string | undefined) => {
      if (!url?.startsWith('lawh://')) return
      const ayah = url.match(/^lawh:\/\/ayah\/(\d+)/)
      if (ayah) {
        const i = Number(ayah[1])
        navigate(`read/${quran.pageOf(i)}?a=${i}`)
      } else {
        const mark = wirdMark.get()
        const plan = khatma.get()
        if (mark) navigate(`read/${mark.page}?a=${mark.ayah}`)
        else if (plan && plan.progress < quran.pageCount) navigate(`read/${plan.progress + 1}`)
        else navigate(lastRead.get() ? `read/${lastRead.get()!.page}` : 'wird')
      }
    }
    const handles = import('@capacitor/app').then(async ({ App: CapApp }) => {
      open((await CapApp.getLaunchUrl())?.url)
      return Promise.all([CapApp.addListener('appUrlOpen', (e) => open(e.url)), CapApp.addListener('resume', sync)])
    })
    return () => {
      unsubscribe.forEach((u) => u())
      void handles.then((hs) => hs.forEach((h) => void h.remove()))
    }
  }, [quran])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') delete root.dataset.theme
    else root.dataset.theme = theme
  }, [theme])

  if (error) {
    return (
      <main className="center-screen">
        <p>{t('تعذّر تحميل المصحف')}</p>
        <button className="button" onClick={() => location.reload()}>
          {t('إعادة المحاولة')}</button>
      </main>
    )
  }
  if (!quran) {
    return (
      <main className="center-screen">
        <div className="logo">{t('لَوْح')}</div>
      </main>
    )
  }

  const [screen, arg] = route.path
  let content
  if (screen === 'read') {
    const page = Math.min(Math.max(Number(arg) || 1, 1), quran.pageCount)
    const ayah = route.params.get('a')
    content = (
      <Reader page={page} highlight={ayah === null ? null : Number(ayah)} review={route.params.get('review') === '1'} />
    )
  } else if (screen === 'hifz') {
    content = <Hifz done={route.params.get('done') === '1'} />
  } else if (screen === 'achievements') {
    content = <Achievements />
  } else if (screen === 'summary') {
    const at = route.params.get('at')
    content = <Summary period={route.params.get('p') === 'month' ? 'month' : 'week'} at={at === null ? null : Number(at)} />
  } else if (screen === 'adhkar') {
    content =
      arg === 'morning' || arg === 'evening' ? <Adhkar initial={arg} /> : arg ? <DuaList id={arg} /> : <AdhkarHub />
  } else if (screen === 'today') {
    content = <Today />
  } else if (screen === 'prayer') {
    content = <Prayer />
  } else if (screen === 'qibla') {
    content = <Qibla />
  } else if (screen === 'downloads') {
    content = <Downloads books={route.params.get('t') === 'books'} />
  } else if (screen === 'editions') {
    content = <EditionList />
  } else if (screen === 'edition' && arg) {
    content = <EditionReader id={arg} page={Number(route.path[2]) || 1} />
  } else if (screen === 'playlist') {
    content = <Playlist />
  } else if (screen === 'hadith') {
    const kitab = route.path[2]
    const h = route.params.get('h')
    content = !arg ? (
      <HadithLibrary />
    ) : arg === 'nawawi' ? (
      <HadithList />
    ) : /^\d+$/.test(arg) ? (
      <HadithPage n={Number(arg)} />
    ) : kitab !== undefined ? (
      <KitabScreen id={arg} n={Number(kitab)} highlight={h === null ? null : Number(h)} />
    ) : (
      <HadithBookScreen id={arg} />
    )
  } else if (screen === 'quiz') {
    content = <Quiz />
  } else if (screen === 'wird') {
    content = <Wird />
  } else if (screen === 'search') {
    content = <Search initialQuery={route.params.get('q') ?? ''} />
  } else if (screen === 'settings') {
    content = <SettingsScreen />
  } else {
    content = <Home />
  }

  // Each screen slides in the way it was reached: a new one from the left (the reading direction), back from the right.
  const slide = lastDirection()
  return (
    <QuranContext.Provider value={quran}>
      <div key={screen ?? ''} className={'screen-host' + (slide === 'none' ? '' : ` slide-${slide}`)}>
        {content}
      </div>
      {celebrate && (
        <button className="celebrate-toast" onClick={() => navigate('achievements')}>
          🏆 {celebrate}
        </button>
      )}
    </QuranContext.Provider>
  )
}
