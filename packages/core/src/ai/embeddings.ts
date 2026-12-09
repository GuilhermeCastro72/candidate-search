import { LIMITS } from "@cs/shared";

export const assertEmbeddingDims = (provider: string, vectors: unknown, expectedCount: number): number[][] => {
  if (!Array.isArray(vectors)) throw new Error(`${provider} returned no embeddings`);
  if (vectors.length !== expectedCount) {
    throw new Error(`${provider} returned ${vectors.length} embeddings, expected ${expectedCount}`);
  }
  for (const vector of vectors as unknown[]) {
    const length = Array.isArray(vector) ? vector.length : undefined;
    if (length !== LIMITS.embeddingDim) {
      throw new Error(`${provider} returned an embedding of length ${length ?? "unknown"}, expected ${LIMITS.embeddingDim}`);
    }
    if (!(vector as unknown[]).every((x) => typeof x === "number" && Number.isFinite(x))) {
      throw new Error(`${provider} returned an embedding with a non-finite or non-numeric value`);
    }
  }
  return vectors as number[][];
};

export const l2Normalize = (vector: number[]): number[] => {
  const norm = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0));
  return norm === 0 ? vector : vector.map((x) => x / norm);
};
