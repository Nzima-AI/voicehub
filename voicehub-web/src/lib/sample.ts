import { db } from './db';

export async function hasSample(accountId: string) {
  return (await db.agent.count({ where: { accountId, isSample: true } })) > 0;
}

export async function clearSample(accountId: string) {
  const sampleAgents = await db.agent.findMany({ where: { accountId, isSample: true }, select: { id: true } });
  const agentIds = sampleAgents.map((a) => a.id);
  await db.$transaction([
    db.supportTicket.deleteMany({ where: { accountId, isSample: true } }),
    db.lead.deleteMany({ where: { accountId, isSample: true } }),
    db.call.deleteMany({ where: { accountId, isSample: true } }),
    db.conversation.deleteMany({ where: { accountId, isSample: true } }),
    db.phoneNumber.updateMany({ where: { accountId, agentId: { in: agentIds } }, data: { agentId: null } }),
    db.agent.deleteMany({ where: { accountId, isSample: true } }),
    db.knowledgeBase.deleteMany({ where: { accountId, isSample: true } }),
  ]);
}
