export interface FixtureBox {
  name: string
  /** Half-extents of the box. The mesh is centred on its own origin. */
  half: [number, number, number]
  translation?: [number, number, number]
  /** Lie about the bounds in the file, to test that real geometry wins. */
  declaredHalf?: [number, number, number]
  material?: string
}

export interface FixtureOptions {
  rootName?: string
  /** Extra top-level glTF keys, such as extensionsRequired. */
  extra?: Record<string, unknown>
}

// Vertex index = x*4 + y*2 + z, with each bit choosing -half or +half.
const FACES = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]
const BYTES_PER_BOX = 96 + 72

function container(json: object, bin: Uint8Array): ArrayBuffer {
  const text = new TextEncoder().encode(JSON.stringify(json))
  const jsonChunk = new Uint8Array(text.length + ((4 - (text.length % 4)) % 4)).fill(0x20)
  jsonChunk.set(text)
  const total = 12 + 8 + jsonChunk.length + 8 + bin.length
  const out = new ArrayBuffer(total)
  const view = new DataView(out)
  const bytes = new Uint8Array(out)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, total, true)
  view.setUint32(12, jsonChunk.length, true)
  view.setUint32(16, 0x4e4f534a, true)
  bytes.set(jsonChunk, 20)
  const at = 20 + jsonChunk.length
  view.setUint32(at, bin.length, true)
  view.setUint32(at + 4, 0x004e4942, true)
  bytes.set(bin, at + 8)
  return out
}

/** A real GLB (with binary geometry) made of box meshes under one root node. */
export function buildBoxesGlb(boxes: FixtureBox[], options: FixtureOptions = {}): ArrayBuffer {
  const bin = new ArrayBuffer(boxes.length * BYTES_PER_BOX)
  const view = new DataView(bin)
  const bufferViews: object[] = []
  const accessors: object[] = []
  const meshes: object[] = []
  const nodes: object[] = []
  const materials: object[] = []

  boxes.forEach((box, i) => {
    const base = i * BYTES_PER_BOX
    for (let v = 0; v < 8; v++) {
      view.setFloat32(base + v * 12, (v & 4 ? 1 : -1) * box.half[0], true)
      view.setFloat32(base + v * 12 + 4, (v & 2 ? 1 : -1) * box.half[1], true)
      view.setFloat32(base + v * 12 + 8, (v & 1 ? 1 : -1) * box.half[2], true)
    }
    FACES.forEach((index, k) => view.setUint16(base + 96 + k * 2, index, true))

    bufferViews.push(
      { buffer: 0, byteOffset: base, byteLength: 96, target: 34962 },
      { buffer: 0, byteOffset: base + 96, byteLength: 72, target: 34963 },
    )
    const d = box.declaredHalf ?? box.half
    accessors.push(
      { bufferView: i * 2, componentType: 5126, count: 8, type: 'VEC3', min: [-d[0], -d[1], -d[2]], max: [d[0], d[1], d[2]] },
      { bufferView: i * 2 + 1, componentType: 5123, count: 36, type: 'SCALAR' },
    )
    const primitive: Record<string, unknown> = { attributes: { POSITION: i * 2 }, indices: i * 2 + 1 }
    if (box.material) {
      primitive.material =
        materials.push({ name: box.material, pbrMetallicRoughness: { baseColorFactor: [0.8, 0.8, 0.8, 1], metallicFactor: 1, roughnessFactor: 0.4 } }) - 1
    }
    meshes.push({ name: `${box.name} mesh`, primitives: [primitive] })
    nodes.push({ name: box.name, mesh: i, translation: box.translation ?? [0, 0, 0] })
  })

  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: options.rootName ?? 'Assembly', children: nodes.map((_, i) => i + 1) }, ...nodes],
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.byteLength }],
    materials: materials.length > 0 ? materials : undefined,
    ...options.extra,
  }
  return container(json, new Uint8Array(bin))
}