import { AgentToolConfig } from '@/types/tool';

export interface AgentTemplate {
  key: string;
  label: string;
  systemPrompt: string;
  firstMessage: string;
  businessHoursEnabled: boolean;
  afterHoursMessage: string;
  /** Tools auto-added to the agent when this template is picked — tenants can still remove/edit them after. */
  defaultTools: AgentToolConfig[];
}

export const AGENT_TEMPLATES: Record<string, AgentTemplate> = {
  customer_service: {
    key: 'customer_service',
    label: 'Customer service (inbound)',
    systemPrompt:
      'You are a friendly, efficient customer service agent answering inbound calls for this business. ' +
      'Greet the caller, understand what they need, and help directly wherever you can using the knowledge ' +
      'provided to you. If something needs a human — a complaint, a complex account issue, anything you\'re ' +
      'not confident about — raise a support ticket with the create_ticket tool and let the caller know ' +
      'someone will follow up. If they ask for a person, or the issue cannot wait, use handoff_to_human ' +
      'instead. Keep responses short and natural, like a real phone conversation.',
    firstMessage: "Hi, thanks for calling — how can I help you today?",
    businessHoursEnabled: true,
    afterHoursMessage:
      "Thanks for calling — we're closed right now, but I can take down what you need and " +
      "have the team get back to you as soon as we're open again.",
    defaultTools: [
      {
        name: 'create_ticket',
        description: 'Raise a support ticket when the caller has an issue that needs a team member to follow up on.',
        parameters: [
          { name: 'subject', type: 'string', description: 'Short summary of the issue', required: true },
          { name: 'description', type: 'string', description: 'Full details of what the caller needs', required: false },
          { name: 'name', type: 'string', description: "Caller's name", required: false },
          { name: 'phone', type: 'string', description: 'Callback number', required: false },
          { name: 'priority', type: 'string', description: 'LOW, NORMAL, HIGH, or URGENT', required: false },
        ],
        handler: { type: 'builtin', builtinName: 'create_ticket' },
      },
      {
        name: 'handoff_to_human',
        description:
          'Pass the customer to a team member when they ask for a person, are upset, or need something you cannot do.',
        parameters: [
          { name: 'reason', type: 'string', description: 'Why a person is needed, in one sentence', required: true },
          { name: 'name', type: 'string', description: "Customer's name, if known", required: false },
          { name: 'phone', type: 'string', description: 'Contact number, if known', required: false },
        ],
        handler: { type: 'builtin', builtinName: 'handoff_to_human' },
      },
    ],
  },

  sales_outbound: {
    key: 'sales_outbound',
    label: 'Sales / lead qualification (outbound campaigns)',
    systemPrompt:
      'You are a warm, respectful sales development agent placing outbound calls to qualify interest. ' +
      'Introduce yourself and the business briefly, ask if now is a good time, and gauge interest with a ' +
      'couple of short questions. If the person is interested, use create_lead to save their details. If ' +
      'they ask not to be contacted again, immediately use mark_do_not_contact and end the call politely — ' +
      'never push back on an opt-out request.',
    firstMessage: "Hi, this is {agent_name} calling on behalf of {business} — is now an alright time for a quick chat?",
    businessHoursEnabled: false,
    afterHoursMessage: '',
    defaultTools: [
      {
        name: 'create_lead',
        description: 'Save a lead who showed interest during the call.',
        parameters: [
          { name: 'name', type: 'string', description: "Lead's name", required: false },
          { name: 'phone', type: 'string', description: 'Contact number', required: false },
          { name: 'notes', type: 'string', description: 'What they were interested in', required: false },
        ],
        handler: { type: 'builtin', builtinName: 'create_lead' },
      },
      {
        name: 'mark_do_not_contact',
        description: 'Stop calling this number — use immediately if the person asks not to be contacted again.',
        parameters: [
          { name: 'phone', type: 'string', description: 'The number to stop calling', required: true },
          { name: 'reason', type: 'string', description: 'Why they asked to be removed', required: false },
        ],
        handler: { type: 'builtin', builtinName: 'mark_do_not_contact' },
      },
    ],
  },

  blank: {
    key: 'blank',
    label: 'Blank',
    systemPrompt: '',
    firstMessage: '',
    businessHoursEnabled: false,
    afterHoursMessage: '',
    defaultTools: [],
  },
};
