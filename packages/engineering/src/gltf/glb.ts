export const GLB_MAGIC = 0x46546c67 // "glTF"
const CHUNK_JSON = 0x4e4f534a
const CHUNK_BIN = 0x004e4942

export interface GlbContents {
  json: unknown
  /** The binary data block, if the file has one. */
  bin: Uint8Array | null
  warnings: string[]
}

export type GlbResult = { ok: true; value: GlbContents } | { ok: false; errors: string[] }

const fail = (message: string): GlbResult => ({ ok: false, errors: [message] })

/** Reads the GLB container only (header and data blocks). Never throws. */
export function parseGlb(buffer: ArrayBuffer): GlbResult {
  if (buffer.byteLength < 20) return fail('The file is too small to be a GLB model.')
  const view = new DataView(buffer)

  if (view.getUint32(0, true) !== GLB_MAGIC) {
    return fail('This is not a GLB file (wrong header). If it is a .gltf file, export it as glTF Binary (.glb).')
  }
  const version = view.getUint32(4, true)
  if (version !== 2) return fail(`Unsupported GLB version ${version}. Only version 2 is supported.`)

  const declared = view.getUint32(8, true)
  if (declared > buffer.byteLength) return fail('The file is truncated: its header says it is larger than the data received.')

  const warnings: string[] = []
  if (declared < buffer.byteLength) warnings.push('The file has extra data after the model, which was ignored.')

  let offset = 12
  let index = 0
  let json: unknown
  let hasJson = false
  let bin: Uint8Array | null = null

  while (offset + 8 <= declared) {
    const length = view.getUint32(offset, true)
    const type = view.getUint32(offset + 4, true)
    const start = offset + 8
    const stop = start + length
    if (stop > declared) return fail('The file is damaged: a data block extends past the end of the file.')

    if (index === 0) {
      if (type !== CHUNK_JSON) return fail('The first data block of a GLB file must be JSON.')
      let text: string
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(buffer, start, length))
      } catch {
        return fail('The model description is not valid text.')
      }
      try {
        json = JSON.parse(text)
      } catch {
        return fail('The model description is not valid JSON.')
      }
      hasJson = true
    } else if (type === CHUNK_BIN && bin === null) {
      bin = new Uint8Array(buffer, start, length)
    } // other blocks are ignored, as the format requires

    offset = stop
    index++
  }

  if (!hasJson) return fail('The file has no model description.')
  return { ok: true, value: { json, bin, warnings } }
}