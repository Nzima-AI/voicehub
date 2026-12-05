/** The four roles, in order, with what each one can do. Shared by server and client. */
export const ROLE_OPTIONS = [
  { value: 'OWNER', label: 'Owner', hint: 'Everything, including billing and deleting the workspace' },
  { value: 'ADMIN', label: 'Admin', hint: 'Everything except owner access' },
  { value: 'AGENT_MANAGER', label: 'Agent manager', hint: 'Builds agents, answers conversations, runs campaigns' },
  { value: 'VIEWER', label: 'Viewer', hint: 'Reads everything, changes nothing' },
] as const;
