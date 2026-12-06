import type { Env } from "./env";

/**
 * AI integration boundary.
 *
 * CityCare ships with a transparent, rule-based engine (see `worker/ai.ts`). It is
 * NOT a trained ML model: every score is a documented arithmetic combination of
 * report fields, and every suggestion can be reviewed or overridden by a human.
 *
 * To attach a real model later:
 *  1. implement `AiProvider` below (e.g. a vision endpoint for issue detection or a
 *     speech-to-text endpoint for voice notes),
 *  2. register it in `resolveAiProvider`,
 *  3. set `AI_PROVIDER`/`AI_API_KEY` as Worker secrets,
 *  4. add the capability to the `live` list in `worker/routes/ai.ts` only once it
 *     actually returns results, so the UI never claims unimplemented intelligence.
 */

export type AiMode = "rule-based" | "external-model";

export interface ImageDetectionRequest {
  imageUrl: string;
  mimeType: string;
}

export interface ImageDetectionResult {
  category: string;
  confidence: number;
  labels: string[];
}

export interface SpeechRequest {
  audioUrl: string;
  mimeType: string;
}

export interface AiProvider {
  readonly id: string;
  readonly mode: AiMode;
  readonly model: string | null;
  /** Vision-based civic issue detection. Implemented only by external providers. */
  detectImageIssue?(request: ImageDetectionRequest): Promise<ImageDetectionResult>;
  /** Voice-note transcription. Implemented only by external providers. */
  transcribeAudio?(request: SpeechRequest): Promise<{ text: string; language: string }>;
}

/** The engine that is actually running in this build. */
export const ruleBasedProvider: AiProvider = {
  id: "citycare-rules-v1",
  mode: "rule-based",
  model: null,
};

export interface AiProviderStatus {
  id: string;
  mode: AiMode;
  model: string | null;
  externalModelsConfigured: boolean;
  requestedProvider: string | null;
  note: string;
}

export function resolveAiProvider(env: Env): { provider: AiProvider; status: AiProviderStatus } {
  // No external provider is registered yet; an unknown request falls back to the
  // rule engine so behaviour stays deterministic and honest.
  const requested = env.AI_PROVIDER ?? null;
  const provider = ruleBasedProvider;
  return {
    provider,
    status: {
      id: provider.id,
      mode: provider.mode,
      model: provider.model,
      externalModelsConfigured: false,
      requestedProvider: requested,
      note:
        "Priority scoring, department routing, duplicate matching, summarisation and keyword category hints are computed with transparent rules. No trained model, vision API or speech API is connected.",
    },
  };
}
