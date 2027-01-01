import { beforeEach, describe, expect, it } from 'vitest'
import { khatma, pageFinished, pageTurnedBack, startKhatma, wirdMark } from './hifz'

// Ayah indexes only need to differ per page here.
const ayahOf = (page: number) => page * 10

describe('the wird mark follows page turns', () => {
  beforeEach(() => {
    khatma.set(null)
    wirdMark.set({ ayah: ayahOf(318), page: 318, at: 0 })
  })

  it('moves forward, and back again', () => {
    pageFinished(318, ayahOf(319))
    expect(wirdMark.get()).toMatchObject({ page: 319, ayah: ayahOf(319) })
    pageTurnedBack(319, ayahOf(318))
    expect(wirdMark.get()).toMatchObject({ page: 318, ayah: ayahOf(318) })
    pageTurnedBack(318, ayahOf(317))
    expect(wirdMark.get()).toMatchObject({ page: 317, ayah: ayahOf(317) })
  })

  it('stays put while browsing somewhere else', () => {
    pageTurnedBack(50, ayahOf(49))
    pageFinished(50, ayahOf(51))
    expect(wirdMark.get()).toMatchObject({ page: 318 })
  })

  it('keeps the khatma on the same page as the mark', () => {
    startKhatma({ start: 0, pagesPerDay: 3, progress: 0 }, 0)
    pageFinished(1, ayahOf(2))
    pageFinished(2, ayahOf(3))
    pageTurnedBack(3, ayahOf(2))
    expect(khatma.get()!.progress).toBe(1)
    pageFinished(2, ayahOf(3))
    expect(khatma.get()!.progress).toBe(2)
    expect(wirdMark.get()).toMatchObject({ page: 3 })
  })
})
