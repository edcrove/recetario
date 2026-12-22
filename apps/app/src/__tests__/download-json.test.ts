// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { platform, mockShare } = vi.hoisted(() => ({
  platform: { OS: 'web' as string },
  mockShare: vi.fn(async () => ({})),
}))
vi.mock('react-native', () => ({ Platform: platform, Share: { share: mockShare } }))

import { downloadJson } from '../utils/downloadJson'

describe('downloadJson', () => {
  beforeEach(() => vi.clearAllMocks())

  it('downloads a file on web', async () => {
    platform.OS = 'web'
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    await downloadJson('recetario.json', { a: 1 })
    expect(click).toHaveBeenCalled()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x')
    expect(mockShare).not.toHaveBeenCalled()
  })

  it('opens the share sheet on native', async () => {
    platform.OS = 'ios'
    await downloadJson('recetario.json', { a: 1 })
    expect(mockShare).toHaveBeenCalledWith({ title: 'recetario.json', message: '{\n  "a": 1\n}' })
  })
})
