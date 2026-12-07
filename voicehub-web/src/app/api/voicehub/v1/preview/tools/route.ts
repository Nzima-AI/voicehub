import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { verifyRuntimeSignature } from '@/lib/hmac';
import { executeAgentTool } from '@/lib/toolDispatch';
import { isCrmProvider } from '@/lib/crmOptions';
import { lookupSavedCrm } from '@/lib/crm';

const requestSchema = z.object({
  accountId: z.string().min(1).max(64),
  agentId: z.string().min(1).max(64),
  crm: z.string().optional(),
  tool: z.enum(['search_knowledge_base', 'lookup_crm']),
  args: z.object({
    query: z.string().max(300).optional(),
    email: z.string().trim().email().max(254).optional(),
    reference: z.string().trim().max(60).optional(),
  }),
});

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifyRuntimeSignature(raw, req.headers.get('x-voicehub-signature'))) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
  }
  const parsed = requestSchema.safeParse(await new Response(raw).json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: 'Invalid tool arguments.' });
  const { accountId, agentId, tool, args, crm } = parsed.data;
  const agent = await db.agent.findFirst({ where: { id: agentId, accountId, isActive: true }, select: { id: true } });
  if (!agent) return NextResponse.json({ success: false, error: 'Agent is unavailable.' });
  if (tool === 'search_knowledge_base') {
    return NextResponse.json(await executeAgentTool({ accountId, agentId, toolName: tool, args }));
  }
  if (!args.email) return NextResponse.json({ success: false, error: 'A test contact email is required.' });
  if (crm === 'demo') {
    const found = args.email.toLowerCase() === 'sam@example.com' && (!args.reference || /^(?:demo[- ]?)?1042$/i.test(args.reference));
    return NextResponse.json({ success: true, found, ...(found && args.reference ? { reference: 'DEMO-1042', status: 'In progress' } : {}) });
  }
  if (!isCrmProvider(crm)) return NextResponse.json({ success: false, error: 'No CRM was selected for this preview.' });
  if (args.reference && crm !== 'webhook') {
    return NextResponse.json({ success: false, error: 'This connector supports contact matching. Case status requires a CRM webhook.' });
  }
  try {
    const result = await lookupSavedCrm(accountId, crm, { email: args.email, reference: args.reference });
    return NextResponse.json({ success: true, ...result });
  } catch {
    return NextResponse.json({ success: false, error: 'CRM lookup unavailable. Check the connection in Integrations.' });
  }
}
