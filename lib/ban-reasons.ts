import type { BanReason } from "@/lib/db/schema";

// Shown to admins, and to the suspended player themselves.
export const BAN_REASONS: Record<BanReason, string> = {
  harassment: "Harassment or threats",
  inappropriate_content: "Inappropriate content or username",
  cheating: "Cheating",
  report_abuse: "Misusing the Report button",
  spam: "Spam or fake account",
  underage: "Under 16",
  other: "Something else",
};

// Reasons serious enough to delete an account. "The owner asked by email" is missing on purpose: we
// don't hold email addresses, so we can't tell the owner from someone pretending. Owners can delete
// their own account with their password, even while suspended.
export const DELETE_REASONS = ["underage", "inappropriate_content", "spam", "other"] as const satisfies readonly BanReason[];
export type DeleteReason = (typeof DELETE_REASONS)[number];
