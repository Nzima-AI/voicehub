import type { AgentToolConfig, BuiltinName } from '@/types/tool';

/** Ready-made tools an agent can be given in one click, with the wording the AI reads. */
export const PRESET_TOOLS: { tool: AgentToolConfig; title: string; needs?: 'store' | 'calendar' }[] = [
  {
    title: 'Look up an order', needs: 'store',
    tool: {
      name: 'lookup_order',
      description: 'Look up the status of a customer’s order in the shop. Ask for the order number, and for the email or phone number on the order before sharing items or tracking.',
      parameters: [
        { name: 'order_number', type: 'string', description: 'The order number, for example 1042', required: true },
        { name: 'email_or_phone', type: 'string', description: 'The email address or phone number the customer used for the order', required: false },
      ],
      handler: { type: 'builtin', builtinName: 'lookup_order' },
    },
  },
  {
    title: 'Check free appointment times', needs: 'calendar',
    tool: {
      name: 'check_availability',
      description: 'See which appointment times are free on a day. Use before offering times to the customer.',
      parameters: [{ name: 'date', type: 'string', description: 'The day as YYYY-MM-DD, or "today" or "tomorrow"', required: true }],
      handler: { type: 'builtin', builtinName: 'check_availability' },
    },
  },
  {
    title: 'Book an appointment', needs: 'calendar',
    tool: {
      name: 'book_appointment',
      description: 'Book one of the free times from check_availability once the customer has chosen it. Read the day and time back to confirm.',
      parameters: [
        { name: 'date', type: 'string', description: 'The day as YYYY-MM-DD', required: true },
        { name: 'time', type: 'string', description: 'The start time as HH:MM, 24-hour', required: true },
        { name: 'name', type: 'string', description: 'The customer’s name', required: true },
        { name: 'phone', type: 'string', description: 'A number to reach them on', required: false },
        { name: 'notes', type: 'string', description: 'What the appointment is for', required: false },
      ],
      handler: { type: 'builtin', builtinName: 'book_appointment' },
    },
  },
];

export const presetFor = (name: BuiltinName) => PRESET_TOOLS.find((p) => p.tool.name === name);
