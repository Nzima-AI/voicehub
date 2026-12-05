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
  conversation_assigned: 'Assigned a conversation',
  payment_failed: 'A monthly payment failed',
  agent_tests_run: 'Ran practice questions',
  holiday_added: 'Added a closed day',
  two_step_on: 'Turned on two-step sign-in',
  connection_added: 'Connected a shop or calendar',
  email_inbox_saved: 'Changed the email inbox',
  agency_on: 'Turned on agency mode',
  agency_client_created: 'Created a client workspace',
  email_inbox_off: 'Turned off the email inbox',
  connection_removed: 'Disconnected a shop or calendar',
  whatsapp_template_sent: 'Sent a WhatsApp template',
  two_step_off: 'Turned off two-step sign-in',
  recovery_codes_replaced: 'Made new recovery codes',
  retention_changed: 'Changed how long records are kept',
  customer_data_exported: 'Exported a customer’s data',
  customer_data_deleted: 'Deleted a customer’s data',
  audit_exported: 'Downloaded the activity log',
  sla_changed: 'Changed the response target',
  api_key_created: 'Created an API key',
  api_key_revoked: 'Revoked an API key',
  webhook_saved: 'Saved a webhook',
  webhook_deleted: 'Deleted a webhook',
  agent_version_restored: 'Restored an agent version',
  knowledge_gap_answered: 'Answered a question the agent couldn’t',
  knowledge_gap_dismissed: 'Dismissed an unanswered question',
  plan_cancelled: 'Cancelled the plan',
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
