import { MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { applyLook } from './look'

describe('applyLook', () => {
  it('lights a standard material cyan, and restores its authored emissive exactly', () => {
    const m = new MeshStandardMaterial({ emissive: '#101010', emissiveIntensity: 0.5 })
    const before = m.emissive.getHexString()
    applyLook([m], { glow: 0.7, opacity: 1 })
    expect(m.emissive.getHexString()).toBe('22d3ee')
    expect(m.emissiveIntensity).toBe(0.7)
    applyLook([m], { glow: 0, opacity: 1 })
    expect(m.emissive.getHexString()).toBe(before)
    expect(m.emissiveIntensity).toBe(0.5)
  })

  it('ignores a tiny glow, so idle parts keep their authored look', () => {
    const m = new MeshStandardMaterial({ emissive: '#000000' })
    applyLook([m], { glow: 0.03, opacity: 1 })
    expect(m.emissive.getHexString()).toBe('000000')
  })

  it('fades a part and restores opacity, transparency and depth writing', () => {
    const m = new MeshStandardMaterial()
    applyLook([m], { glow: 0, opacity: 0.18 })
    expect([m.opacity, m.transparent, m.depthWrite]).toEqual([0.18, true, false])
    applyLook([m], { glow: 0, opacity: 1 })
    expect([m.opacity, m.transparent, m.depthWrite]).toEqual([1, false, true])
  })

  it('never makes an already see-through material more opaque', () => {
    const m = new MeshStandardMaterial({ opacity: 0.5, transparent: true })
    applyLook([m], { glow: 0, opacity: 1 })
    expect([m.opacity, m.transparent]).toEqual([0.5, true])
    applyLook([m], { glow: 0, opacity: 0.2 })
    expect(m.opacity).toBe(0.2)
  })

  it('tints unlit materials, which have no emissive channel, and restores them', () => {
    const m = new MeshBasicMaterial({ color: '#808080' })
    const before = m.color.getHexString()
    applyLook([m], { glow: 0.5, opacity: 1 })
    expect(m.color.getHexString()).not.toBe(before)
    applyLook([m], { glow: 0, opacity: 1 })
    expect(m.color.getHexString()).toBe(before)
  })

  it('remembers the original look only the first time', () => {
    const m = new MeshStandardMaterial({ emissive: '#202020', emissiveIntensity: 0.3 })
    const before = m.emissive.getHexString()
    applyLook([m], { glow: 0.4, opacity: 1 })
    applyLook([m], { glow: 0.7, opacity: 0.5 })
    applyLook([m], { glow: 0, opacity: 1 })
    expect(m.emissive.getHexString()).toBe(before)
    expect(m.emissiveIntensity).toBe(0.3)
  })

  it('applies to every material given', () => {
    const a = new MeshStandardMaterial()
    const b = new MeshStandardMaterial()
    applyLook([a, b], { glow: 0.7, opacity: 1 })
    expect([a.emissive.getHexString(), b.emissive.getHexString()]).toEqual(['22d3ee', '22d3ee'])
  })
})