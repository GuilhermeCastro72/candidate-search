import { LIMITS } from "@cs/shared";

export const assertEmbeddingDims = (provider: string, vectors: unknown): number[][] => {
  if (!Array.isArray(vectors)) throw new Error(`${provider} returned no embeddings`);
  for (const vector of vectors as unknown[]) {
    const length = Array.isArray(vector) ? vector.length : undefined;
    if (length !== LIMITS.embeddingDim) {
      throw new Error(`${provider} returned an embedding of length ${length ?? "unknown"}, expected ${LIMITS.embeddingDim}`);
    }
  }
  return vectors as number[][];
};

export const l2Normalize = (vector: number[]): number[] => {
  const norm = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0));
  return norm === 0 ? vector : vector.map((x) => x / norm);
};
