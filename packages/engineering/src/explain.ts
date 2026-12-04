import { connectionsOf, indexModel, leafIdsWithin } from './hierarchy'
import type { ModelDef } from './schema'

export interface ExplanationContext {
  model: ModelDef
  componentId: string
}

export interface Explanation {
  text: string
  /** 'metadata' is built only from the model's own data. A future provider would say 'ai'. */
  source: 'metadata' | 'ai'
  /** Facts the text relies on, so a reader or a test can check nothing specific was invented. */
  facts: string[]
}

export interface ExplanationProvider {
  readonly id: string
  explain(ctx: ExplanationContext): Explanation | Promise<Explanation>
}

const sentence = (s: string): string => {
  const t = s.trim()
  return /[.!?]$/.test(t) ? t : `${t}.`
}

const unique = <T>(items: T[]): T[] => [...new Set(items)]

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** Deterministic explanation built only from the component's own metadata. */
export function describeFromMetadata(ctx: ExplanationContext): Explanation {
  const index = indexModel(ctx.model)
  const c = index.byId.get(ctx.componentId)
  if (!c) throw new Error(`Unknown component "${ctx.componentId}"`)

  const nameOf = (id: string) => index.byId.get(id)?.name ?? id
  const parent = c.parentId ? index.byId.get(c.parentId) : undefined
  const facts: string[] = [c.name]
  const parts: string[] = []

  if (parent) {
    facts.push(parent.name)
    parts.push(`${c.name} is ${c.kind === 'assembly' ? 'a sub-assembly' : 'a part'} of the ${parent.name}.`)
  } else {
    parts.push(`${c.name} is the top-level assembly of this model.`)
  }

  parts.push(sentence(c.function))

  if (c.kind === 'assembly') {
    const n = leafIdsWithin(index, c.id).length
    parts.push(`It contains ${n} part${n === 1 ? '' : 's'}.`)
  } else if (c.material) {
    facts.push(c.material)
    parts.push(`Material: ${sentence(c.material)}`)
  }

  const links = connectionsOf(ctx.model, c.id)
  if (links.length > 0) {
    facts.push(...links.map((l) => nameOf(l.other)))
    const described = unique(links.map((l) => `${nameOf(l.other)} (${l.kind.replace('-', ' ')})`))
    parts.push(`It connects to ${joinList(described)}.`)
  }

    if (ctx.model.dataQuality === 'sample') {
    parts.push('This description is illustrative sample data, not a manufacturer specification.')
  }
  if (ctx.model.dataQuality === 'imported') {
    parts.push('This model was imported from a file: names and structure come from the file, and function and material are not specified.')
  }
  return { text: parts.join(' '), source: 'metadata', facts: unique(facts) }
}

export const metadataProvider: ExplanationProvider = { id: 'metadata', explain: describeFromMetadata }

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), ms)
    promise.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

/** Uses `primary`; if it throws, rejects or takes too long, uses `fallback`. The UI never waits on a broken provider. */
export function withFallback(
  primary: ExplanationProvider,
  fallback: ExplanationProvider,
  timeoutMs = 4000,
): ExplanationProvider {
  return {
    id: `${primary.id}+${fallback.id}`,
    async explain(ctx) {
      try {
        return await withTimeout(Promise.resolve(primary.explain(ctx)), timeoutMs)
      } catch {
        return fallback.explain(ctx)
      }
    },
  }
}