export const LIMITS = {
  maxFileBytes: 5 * 1024 * 1024,
  maxResumesPerAccount: 50,
  questionsPerHour: 20,
  guestTtlHours: 24,
  maxPdfPages: 50,
  embeddingDim: 768,
} as const;

export const COPY = {
  demoWarning: "Demo project. Don't upload real resumes.",
  aiQuota:
    "The demo has hit its free AI limit for now. Try again later, or run it locally with Ollama (instructions in the README).",
  waking: "Waking up the server…",
  noReadyResumes: "Upload resumes and wait for them to finish processing first.",
  noText: "No text found. Scanned PDFs aren't supported yet.",
  encrypted: "This PDF is password-protected.",
  tooManyPages: `This PDF has more than ${LIMITS.maxPdfPages} pages.`,
  processingFailed: "Processing failed. Try uploading again later.",
  passwordRequired: "Enter a password.",
  passwordTooShort: "Password must be at least 8 characters.",
  passwordTooLong: "Password must be at most 72 bytes long.",
  invalidEmail: "Enter a valid email address.",
  invalidBody: "Invalid request.",
  emailTaken: "An account with this email already exists.",
  invalidCredentials: "Incorrect email or password.",
  unauthenticated: "Sign in to continue.",
  payloadTooLarge: "The request is too large.",
  notFound: "Not found.",
  internalError: "Something went wrong. Try again.",
  malformedJson: "The request body is not valid JSON.",
} as const;
