export const FEEDBACK_NOTICE_KEY = "usability_feedback_december_2026_seen";

export function shouldShowFeedbackNotice(metadata: Record<string, unknown> | undefined): boolean {
  return metadata?.[FEEDBACK_NOTICE_KEY] !== true;
}