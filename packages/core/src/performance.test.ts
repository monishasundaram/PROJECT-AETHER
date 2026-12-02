import { describe, expect, it } from 'vitest'
import { EMPTY_RENDER } from './monitor'
import { assessPerformance, type PerfInput } from './performance'

const healthy: PerfInput = {
  render: { ...EMPTY_RENDER, fps: 60 },
  tracking: { fps: 30, inferenceMs: 10, delegate: 'GPU', hands: 1 },
  cameraActive: true,
  quality: 'medium',
  memory: { usedMB: 100, limitMB: 2048 },
}
const with_ = (p: Partial<PerfInput>): PerfInput => ({ ...healthy, ...p })

describe('assessPerformance', () => {
  it('says nothing when everything is healthy', () => {
    expect(assessPerformance(healthy)).toEqual([])
  })

  it('treats very low render FPS as an error and suggests lowering quality', () => {
    const [a] = assessPerformance(with_({ render: { ...EMPTY_RENDER, fps: 18 } }))
    expect(a.tone).toBe('error')
    expect(a.text).toMatch(/Lower graphics quality/)
  })

  it('does not suggest lowering quality when it is already at the lowest', () => {
    const [a] = assessPerformance(with_({ quality: 'low', render: { ...EMPTY_RENDER, fps: 18 } }))
    expect(a.text).toMatch(/already at its lowest/)
  })

  it('warns when render FPS is slightly under target, and ignores it before it is measured', () => {
    expect(assessPerformance(with_({ render: { ...EMPTY_RENDER, fps: 27 } }))[0].tone).toBe('warn')
    expect(assessPerformance(with_({ render: { ...EMPTY_RENDER, fps: 0 } }))).toEqual([])
  })

  it('flags slow tracking, slow inference and CPU fallback only while the camera is on', () => {
    const slow = { fps: 15, inferenceMs: 45, delegate: 'CPU' as const, hands: 1 }
    expect(assessPerformance(with_({ tracking: slow }))).toHaveLength(3)
    expect(assessPerformance(with_({ tracking: slow, cameraActive: false }))).toEqual([])
  })

  it('flags high memory use', () => {
    const [a] = assessPerformance(with_({ memory: { usedMB: 1800, limitMB: 2048 } }))
    expect(a.text).toMatch(/88%/)
  })
})