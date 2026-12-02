export interface WorkspaceSummary {
  id: string
  name: string
  revision: number
  objectCount: number
  createdAt: string
  updatedAt: string
}

export interface WorkspaceFull extends WorkspaceSummary {
  /** Validated by the caller (the 3D engine parses it), not by the API client. */
  payload: unknown
}

export interface SettingsRecord {
  revision: number
  data: Record<string, unknown>
  updatedAt: string
}