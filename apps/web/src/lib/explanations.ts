import { metadataProvider, type ExplanationProvider } from '@aether/engineering'

/**
 * The explanation provider the UI uses. To add AI-written explanations later, replace this with
 * withFallback(aiProvider, metadataProvider): the deterministic text then covers any failure.
 */
export const explanationProvider: ExplanationProvider = metadataProvider