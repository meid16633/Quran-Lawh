import { CARD_THEMES, type CardTheme, roundRect, wrapWords } from './ayahImage'
import { t } from './i18n'

/**
 * Ayahs as a short video to share: each ayah in turn on a card, drawn on a canvas and recorded by the browser itself
 * (MediaRecorder), with the reader's own voice or without sound. Nothing is sent anywhere; the file is made on the
 * device and handed to the system's share sheet.
 *
 * The reciters' recordings (EveryAyah) are not put into videos: they are free to listen to, but we found no licence
 * that lets them be copied into files passed on to others.
 */
export const VIDEO_SIZE = { width: 720, height: 1280 }

export interface Slide {
  /** The verse, ending with its number. */
  text: string
  reference: string
}

export function videoSupported(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype
  )
}

/** The first format the browser can record: MP4 on iPhone (and new Chrome), WebM elsewhere. */
export function videoType(): string | undefined {
  return ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(
    (t) => MediaRecorder.isTypeSupported(t),
  )
}

/** Seconds an ayah stays on screen in a video without sound: long enough to read it slowly. */
export function silentSeconds(text: string): number {
  return Math.min(14, Math.max(4, text.split(' ').length * 0.75))
}

/** Lines of a verse and the font size that fits them in the card's text area. */
function layout(ctx: CanvasRenderingContext2D, text: string, width: number, height: number) {
  const words = text.split(' ')
  let size = 64
  let lines: string[] = []
  for (; size >= 20; size -= 2) {
    ctx.font = `${size}px Hafs`
    lines = wrapWords(words, width, (s) => ctx.measureText(s).width)
    if (lines.length * size * 2 <= height) break
  }
  return { size, lines }
}

/**
 * Draws one frame: the card, the ayah, its reference, a line showing how far the video has come, and the app's name.
 * `fade` (0 to 1) brings the ayah in at its start.
 */
export function drawSlide(ctx: CanvasRenderingContext2D, slide: Slide, theme: CardTheme, progress: number, fade = 1) {
  const { width: W, height: H } = VIDEO_SIZE
  const p = CARD_THEMES[theme]
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, p.bg[0])
  bg.addColorStop(1, p.bg[1])
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = p.frame
  ctx.lineWidth = 4
  roundRect(ctx, 32, 32, W - 64, H - 64, 28)
  ctx.stroke()
  ctx.lineWidth = 1.5
  roundRect(ctx, 46, 46, W - 92, H - 92, 20)
  ctx.stroke()
  ctx.fillStyle = p.frame
  for (const y of [32, H - 32]) {
    ctx.save()
    ctx.translate(W / 2, y)
    ctx.rotate(Math.PI / 4)
    ctx.fillRect(-9, -9, 18, 18)
    ctx.restore()
  }

  ctx.direction = 'rtl'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const area = { top: 170, bottom: 1010, width: 580 }
  const { size, lines } = layout(ctx, slide.text, area.width, area.bottom - area.top)
  const lineHeight = size * 2
  const top = area.top + (area.bottom - area.top - lines.length * lineHeight) / 2 + lineHeight / 2
  ctx.globalAlpha = Math.max(0, Math.min(1, fade))
  ctx.fillStyle = p.text
  ctx.font = `${size}px Hafs`
  lines.forEach((line, k) => ctx.fillText(line, W / 2, top + k * lineHeight))
  ctx.globalAlpha = 1

  ctx.fillStyle = p.muted
  ctx.font = '600 28px system-ui, -apple-system, "Segoe UI", "Noto Sans Arabic", Tahoma, sans-serif'
  ctx.fillText(slide.reference, W / 2, 1080)
  // How far the video has come.
  ctx.globalAlpha = 0.25
  ctx.fillStyle = p.frame
  roundRect(ctx, 140, 1130, W - 280, 6, 3)
  ctx.fill()
  ctx.globalAlpha = 1
  if (progress > 0) {
    const w = (W - 280) * Math.min(1, progress)
    roundRect(ctx, W - 140 - w, 1130, w, 6, 3)
    ctx.fill()
  }
  ctx.font = '34px Hafs'
  ctx.fillText(t('لَوْح'), W / 2, 1190)
}

/** Records a canvas, with an optional sound track, into one file. */
export class CanvasRecorder {
  private media: MediaRecorder | null = null
  private chunks: Blob[] = []

  start(canvas: HTMLCanvasElement, audio?: MediaStream) {
    const stream = canvas.captureStream(30)
    audio?.getAudioTracks().forEach((t) => stream.addTrack(t))
    const type = videoType()
    this.media = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 2_500_000 })
    this.chunks = []
    this.media.ondataavailable = (e) => {
      if (e.data.size) this.chunks.push(e.data)
    }
    this.media.start(500)
  }

  stop(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const media = this.media
      if (!media || media.state === 'inactive') return reject(new Error('not recording'))
      media.onstop = () => {
        media.stream.getTracks().forEach((t) => t.stop())
        resolve(new Blob(this.chunks, { type: media.mimeType || 'video/webm' }))
      }
      media.stop()
    })
  }
}

export const videoExtension = (blob: Blob) => (blob.type.includes('mp4') ? 'mp4' : 'webm')
