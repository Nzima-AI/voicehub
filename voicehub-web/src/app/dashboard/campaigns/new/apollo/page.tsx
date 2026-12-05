import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import CampaignLeadPicker from '@/components/CampaignLeadPicker';
import { ApolloLead } from '@/lib/apollo';
import { featureAllowed } from '@/lib/plan';

export default async function NewCampaignPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;

  if (!hasRole(role, 'AGENT_MANAGER')) {
    return <p className="text-red-600">You don't have permission to create campaigns on this account.</p>;
  }

  if (!(await featureAllowed(accountId, 'campaigns'))) {
    return (
      <div>
        <h1 className="page-title mb-4">New campaign</h1>
        <p className="vh-plan-notice">Outbound campaigns are part of the Business plan. <a href="/dashboard/billing">Upgrade under Billing</a> to start calling leads.</p>
      </div>
    );
  }

  const [agents, numbers, apolloConnection] = await Promise.all([
    db.agent.findMany({ where: { accountId, isActive: true }, orderBy: { name: 'asc' } }),
    db.phoneNumber.findMany({ where: { accountId }, orderBy: { createdAt: 'asc' } }),
    db.apolloConnection.findUnique({ where: { accountId } }),
  ]);

  if (!apolloConnection) {
    return (
      <div>
        <h1 className="page-title mb-4">New campaign</h1>
        <p className="text-ink-soft">
          Connect your Apollo.io account first —{' '}
          <a href="/dashboard/settings/apollo" className="text-teal-700 font-medium">go to Settings</a>.
        </p>
      </div>
    );
  }

  if (agents.length === 0 || numbers.length === 0) {
    return (
      <div>
        <h1 className="page-title mb-4">New campaign</h1>
        <p className="text-ink-soft">
          You need at least one active agent and one phone number before creating a campaign.
        </p>
      </div>
    );
  }

  async function createCampaign(formData: FormData) {
    'use server';
    if (!hasRole(role, 'AGENT_MANAGER')) throw new Error('Insufficient permissions.');

    const selectedLeads: ApolloLead[] = JSON.parse(String(formData.get('selectedLeadsJson') ?? '[]'));
    if (selectedLeads.length === 0) throw new Error('Select at least one lead.');

    const consentAcknowledged = formData.get('consentAcknowledged') === 'on';

    const campaign = await db.campaign.create({
      data: {
        accountId,
        name: String(formData.get('name')),
        agentId: String(formData.get('agentId')),
        callerNumberId: String(formData.get('callerNumberId')),
        maxConcurrentCalls: Number(formData.get('maxConcurrentCalls') ?? 2),
        callWindowStart: String(formData.get('callWindowStart') ?? '09:00'),
        callWindowEnd: String(formData.get('callWindowEnd') ?? '17:00'),
        consentAcknowledged,
        consentAcknowledgedBy: consentAcknowledged ? (session as any).email ?? null : null,
        consentAcknowledgedAt: consentAcknowledged ? new Date() : null,
        status: 'DRAFT',
      },
    });

    await db.campaignLead.createMany({
      data: selectedLeads.map((lead) => ({
        campaignId: campaign.id,
        apolloPersonId: lead.apolloPersonId,
        name: lead.name,
        phone: lead.phone!,
        email: lead.email,
        company: lead.company,
        title: lead.title,
      })),
    });

    redirect(`/dashboard/campaigns/${campaign.id}`);
  }

  return (
    <div>
      <h1 className="page-title mb-6">New campaign from Apollo</h1>
      <CampaignLeadPicker
        action={createCampaign}
        agents={agents.map((a) => ({ id: a.id, name: a.name }))}
        numbers={numbers.map((n) => ({ id: n.id, e164: n.e164, label: n.label }))}
      />
    </div>
  );
}
