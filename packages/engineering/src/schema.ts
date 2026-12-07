export type Vec3 = [number, number, number]

/** All round shapes have their axis along local Y. Use a part's `rotation` to re-orient them. */
export type PartShape =
  | { type: 'box'; size: Vec3 }
  | { type: 'cylinder'; radius: number; height: number }
  | { type: 'tube'; outerRadius: number; innerRadius: number; height: number }
  | { type: 'sphere'; radius: number }
  | { type: 'torus'; radius: number; tube: number }
  | {
      /** A mesh from an imported file. The renderer looks it up by asset id and mesh index. */
      type: 'asset'
      assetId: string
      meshIndex: number
      /** Center of the mesh's bounding box in the mesh's own coordinates. The part is positioned by this point. */
      center: Vec3
      /** World scale of the mesh, including the model's normalisation. A negative component means a mirrored part. */
      scale: Vec3
      /** Extents of the part's axis-aligned bounding box in model units. Used for tolerances and placeholders. */
      size: Vec3
    }

    export type AssetShape = Extract<PartShape, { type: 'asset' }>

export type LinkKind =
  | 'bolted'
  | 'press-fit'
  | 'seated'
  | 'threaded'
  | 'sliding'
  | 'clamped'
  | 'keyed'
  | 'pinned'
  | 'mounted'

/** A physical relationship between two parts. Stored once; both parts see it. */
export interface LinkDef {
  a: string
  b: string
  kind: LinkKind
  note?: string
}

export interface ExplodeVector {
  direction: Vec3
  /** Model units at spread 1. Zero = anchor part that never moves. */
  distance: number
}

interface ComponentBase {
  id: string
  name: string
  /** null only for the single root assembly. */
  parentId: string | null
  function: string
  description: string
  /** Free text. Label typical materials as "(typical)" unless verified. */
  material?: string
  /** Only fill with verified values. Shown in the UI when present. */
  specs?: Record<string, string>
}

/** A grouping node in the hierarchy. Has no geometry of its own. */
export interface AssemblyDef extends ComponentBase {
  kind: 'assembly'
}

/** A leaf with its own mesh. Independently selectable and movable. */
export interface PartDef extends ComponentBase {
  kind: 'part'
  shape: PartShape
  color: string
  opacity?: number
  /** Assembled position in model space. */
  position: Vec3
  /** Euler XYZ, radians. */
  rotation?: Vec3
  explode: ExplodeVector
}

export type ComponentDef = AssemblyDef | PartDef

export interface ModelDef {
  id: string
  name: string
  category: string
  description: string
  source: 'procedural' | 'gltf'
  /** 'sample' = illustrative content, not manufacturer or standards data. */
    /** 'sample' = illustrative content; 'verified' = manufacturer or standards data; 'imported' = built from a user file. */
  dataQuality: 'sample' | 'verified' | 'imported'
  /** Height of the model origin above the floor so the assembled model rests on the grid. */
  restY: number
  components: ComponentDef[]
  links: LinkDef[]
}

export const isPart = (c: ComponentDef): c is PartDef => c.kind === 'part'