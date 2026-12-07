export const CRM_OPTIONS = {
  hubspot: { label: 'HubSpot', fields: ['accessToken'] },
  salesforce: { label: 'Salesforce', fields: ['url', 'clientId', 'clientSecret'] },
  dynamics: { label: 'Microsoft Dynamics 365', fields: ['url', 'tenantId', 'clientId', 'clientSecret'] },
  zoho: { label: 'Zoho CRM', fields: ['url', 'clientId', 'clientSecret', 'refreshToken'] },
  pipedrive: { label: 'Pipedrive', fields: ['url', 'accessToken'] },
  webhook: { label: 'Custom CRM webhook', fields: ['url', 'signingSecret'] },
} as const;

export type CrmProvider = keyof typeof CRM_OPTIONS;
export const CRM_PROVIDERS = Object.keys(CRM_OPTIONS) as CrmProvider[];

export function isCrmProvider(value: unknown): value is CrmProvider {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CRM_OPTIONS, value);
}
