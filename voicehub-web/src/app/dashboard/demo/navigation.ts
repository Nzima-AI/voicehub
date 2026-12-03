export const demoSections = ['Overview', 'Conversations', 'Calls', 'Tickets', 'Analytics', 'Agents', 'Knowledge bases', 'Numbers', 'Campaigns', 'Leads', 'Activity', 'Saved replies'] as const;

export function demoView(section: string) {
  return section.toLowerCase().replaceAll(' ', '-');
}

export function demoHref(section: string) {
  return section === 'Overview' ? '/dashboard/demo' : `/dashboard/demo?view=${demoView(section)}`;
}
