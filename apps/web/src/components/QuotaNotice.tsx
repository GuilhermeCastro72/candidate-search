import { COPY } from "@cs/shared";

/** Shown in place of an answer when the API reports `AI_QUOTA`. */
export const QuotaNotice = () => (
  <p role="status" className="max-w-[62ch] border border-ink bg-paper px-4 py-3 leading-relaxed">
    {COPY.aiQuota}
  </p>
);
