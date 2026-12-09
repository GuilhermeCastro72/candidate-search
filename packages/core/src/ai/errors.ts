export class AiQuotaError extends Error {
  constructor(message = "AI provider quota exhausted") {
    super(message);
    this.name = "AiQuotaError";
  }
}

export class AiFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiFormatError";
  }
}
