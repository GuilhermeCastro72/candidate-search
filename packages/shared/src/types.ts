export type AuthUser = { id: string; email: string | null; isGuest: boolean };

export type RoleDto = { id: string; title: string; isDemo: boolean; resumeCount: number; readOnly: boolean };

export type ResumeDto = {
  id: string;
  roleId: string;
  fileName: string;
  candidateName: string | null;
  status: "queued" | "processing" | "ready" | "failed";
  failureReason: string | null;
  pageCount: number | null;
};

export type UploadResult = { uploaded: ResumeDto[]; rejected: { fileName: string; message: string }[] };

/** The 400 body when every file of an upload was rejected: the usual error envelope plus the per-file reasons. */
export type UploadRejectedBody = {
  error: { code: "VALIDATION"; message: string };
  rejected: UploadResult["rejected"];
};
