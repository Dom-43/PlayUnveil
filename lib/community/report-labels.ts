import type { ReportReason } from "@/lib/db/schema";

// How each report reason is shown to admins.
export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  real_person: "About a real person",
  hateful: "Hateful or harassing",
  sexual: "Sexual content",
  personal_details: "Personal details",
  spam: "Spam or advertising",
  broken: "Broken or unsolvable",
  judge_trick: "Tries to trick the AI judge",
  other: "Something else",
};
