import { db } from './db';

/** Plain-language labels for the actions written to AuditLog, shown on /dashboard/activity. */
export const ACTIVITY_LABELS: Record<string, string> = {
  agent_created: 'Created an agent',
  agent_updated: 'Updated an agent',
  conversation_handed_over: 'A conversation was handed to the team',
  conversation_reply: 'Replied to a customer',
  conversation_returned_to_ai: 'Handed a conversation back to the AI',
  conversation_closed: 'Closed a conversation',
  ticket_status_changed: 'Changed a ticket status',
  keyword_reply_saved: 'Saved a keyword auto-reply',
  keyword_reply_deleted: 'Deleted a keyword auto-reply',
  saved_reply_saved: 'Saved a reply template',
  saved_reply_deleted: 'Deleted a reply template',
  sample_loaded: 'Loaded the sample workspace',
  sample_cleared: 'Cleared the sample data',
  popia_consent_recorded: 'Recorded POPIA consent',
  email_changed: 'Changed their sign-in email',
  password_changed: 'Changed their password',
  password_reset: 'Reset their password with a link',
  workspace_renamed: 'Renamed the workspace',
  invite_created: 'Created an invite link',
  member_joined: 'Joined the workspace',
  role_changed: 'Changed a teammate’s role',
  member_removed: 'Removed a teammate',
  reset_link_created: 'Created a password reset link',
  member_left: 'Left the workspace',
};

export function activityLabel(action: string) {
  return ACTIVITY_LABELS[action] ?? action.replace(/_/g, ' ');
}

/** Writes one AuditLog row; never throws, so logging can't break the action it records. */
export async function logActivity(accountId: string, actorEmail: string | null, action: string, metadata?: Record<string, unknown>) {
  try {
    await db.auditLog.create({ data: { accountId, actorEmail, action, metadata: (metadata ?? undefined) as any } });
  } catch {
    /* audit is best-effort */
  }
}
