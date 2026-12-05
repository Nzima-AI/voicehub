export type BuiltinName = 'create_lead' | 'mark_do_not_contact' | 'create_ticket' | 'handoff_to_human' | 'lookup_order' | 'check_availability' | 'book_appointment';

export type ToolParamType = 'string' | 'number' | 'boolean';

export interface ToolParameter {
  name: string;
  type: ToolParamType;
  description: string;
  required: boolean;
}

export type ToolHandler =
  | { type: 'builtin'; builtinName: BuiltinName }
  | { type: 'webhook'; webhookUrl: string }
  | { type: 'static'; staticResponse: string }; // raw JSON string, parsed at execution time

export interface AgentToolConfig {
  name: string;
  description: string;
  parameters: ToolParameter[];
  handler: ToolHandler;
}
