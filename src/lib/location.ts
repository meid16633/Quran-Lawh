import type { Place } from './prayer'
import { t } from './i18n'

/**
 * The device's location, asked for only when the user taps to use it. The position stays on the device: it is used here
 * to work out prayer times and the qibla, and nothing is sent anywhere.
 */
export function currentPlace(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error(t('لا يتيح هذا الجهاز معرفة الموقع. اختر مدينتك من القائمة.')))
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          // About a kilometre is enough for prayer times, and keeps less about where the user is.
          lat: Math.round(p.coords.latitude * 100) / 100,
          lng: Math.round(p.coords.longitude * 100) / 100,
          name: '',
        }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? t('لم يُسمح بمعرفة الموقع. يمكنك السماح له من إعدادات الجهاز، أو اختيار مدينتك من القائمة.')
              : t('تعذّر تحديد الموقع الآن. حاول مرة أخرى، أو اختر مدينتك من القائمة.'),
          ),
        ),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 10 * 60_000 },
    )
  })
}
