export interface AgentFormValues {
  id?: string;
  name: string;
  systemPrompt: string;
  firstMessage: string;
  llmProvider: string;
  llmModel: string;
  ttsVoiceId: string;
  escalationSipUri: string;
  escalationTriggerPhrases: string; // comma-separated in the form, split before saving
  channels: string[];
  knowledgeBaseId: string;
  businessHoursEnabled: boolean;
  businessHoursStart: string;
  businessHoursEnd: string;
  businessDays?: string;
  recordCalls?: boolean;
  language?: string;
  matchCustomerLanguage?: boolean;
  afterHoursMessage: string;
}
