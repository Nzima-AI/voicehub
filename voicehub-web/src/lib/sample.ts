import { randomUUID } from 'node:crypto';
import { db } from './db';

/**
 * "Load sample workspace": a believable South African support desk so a new
 * account (or a pitch) can try every screen before connecting real numbers.
 * Every row it writes carries isSample, so clearSample removes exactly these.
 */

const DAY = 86_400_000;
const PEOPLE = [
  ['Thandi Mokoena', '27821234501'], ['Pieter van Wyk', '27831234502'], ['Ayesha Patel', '27841234503'],
  ['Lerato Dlamini', '27721234504'], ['Johan Botha', '27731234505'], ['Nomsa Khumalo', '27761234506'],
  ['Kagiso Molefe', '27791234507'], ['Riana Smit', '27811234508'], ['Bongani Zulu', '27601234509'],
  ['Megan Pillay', '27621234510'], ['Sipho Ndlovu', '27641234511'], ['Zanele Mthembu', '27651234512'],
] as const;

const KB_TEXT = `Delivery: we deliver across Gauteng on weekdays. Soshanguve, Mabopane and Ga-Rankuwa on Tuesdays and Fridays. Delivery is free on orders over R500, otherwise R65.
Returns: unused items can be returned within 30 days with the slip. Refunds go back to the card used within 5 to 7 working days.
Store hours: Monday to Friday 08:00 to 17:00, Saturday 08:00 to 13:00, closed on Sundays and public holidays.
Payments: card, EFT and SnapScan. Accounts customers pay on 30-day terms.`;

const CALL_LINES: [string, string, string][] = [
  ['When does my order arrive?', 'Your order left our Midrand depot this morning and arrives tomorrow before 17:00.', 'Perfect, thank you.'],
  ['Are you open on Saturday?', 'Yes, Saturdays from 08:00 to 13:00. We are closed on Sundays and public holidays.', 'Great, I will come in then.'],
  ['I was charged twice for my order.', 'I can see two payments of R1,240. I have raised a refund ticket and our accounts team will call you today.', 'Thanks.'],
  ['Do you deliver to Soshanguve?', 'We do, on Tuesdays and Fridays, and delivery is free on orders over R500.', 'Okay, I will order before Friday.'],
  ['Can I speak to a manager please?', 'Of course. I am transferring you to a manager now with a summary of your call.', ''],
];

const CHAT_THREADS: { text: string[]; status: 'AI' | 'HUMAN' | 'CLOSED'; reason?: string; channel: 'WHATSAPP' | 'WEBCHAT' }[] = [
  { channel: 'WHATSAPP', status: 'HUMAN', reason: 'Wants to cancel order 2264 that has already shipped', text: ['Hi, I need to cancel order 2264', 'Order 2264 left our depot yesterday, so I cannot cancel it myself. I am passing you to our team, who can arrange a return.'] },
  { channel: 'WHATSAPP', status: 'AI', text: ['Do you deliver to Soshanguve?', 'Yes, on Tuesdays and Fridays, and delivery is free on orders over R500.', 'Nice, thanks'] },
  { channel: 'WEBCHAT', status: 'HUMAN', reason: 'Asked for a quote on 40 units for a school', text: ['Can I get a bulk price for 40 units for our school?', 'Bulk orders over 20 units get a custom quote. I have passed this to our sales team and they will reply here shortly.'] },
  { channel: 'WEBCHAT', status: 'AI', text: ['What are your hours on Saturday?', 'Saturdays from 08:00 to 13:00. We are closed on Sundays.'] },
  { channel: 'WHATSAPP', status: 'CLOSED', text: ['Please send me a copy of my invoice', 'I have emailed invoice INV-3381 to the address on your account.', 'Got it'] },
  { channel: 'WHATSAPP', status: 'HUMAN', reason: 'Customer asked for a person', text: ['I want to speak to a person', 'I am passing you to one of our team members now. They will reply right here.'] },
  { channel: 'WEBCHAT', status: 'CLOSED', text: ['Can I return shoes without the box?', 'Unused items can be returned within 30 days with the slip. The box helps but is not required.'] },
];

export async function hasSample(accountId: string) {
  return (await db.agent.count({ where: { accountId, isSample: true } })) > 0;
}

export async function loadSample(accountId: string) {
  if (await hasSample(accountId)) return;
  const now = Date.now();

  const kb = await db.knowledgeBase.create({
    data: { accountId, name: 'Store policies and delivery', rawContext: KB_TEXT, isSample: true },
  });

  const frontDesk = await db.agent.create({
    data: {
      accountId, isSample: true, name: 'Front desk agent', knowledgeBaseId: kb.id,
      channels: ['VOICE', 'WHATSAPP', 'WEBCHAT'],
      systemPrompt: 'You answer calls and chats for a Gauteng homeware store. Help from the knowledge base, raise a ticket for anything you cannot solve, and hand over to the team when a customer asks for a person.',
      firstMessage: 'Hi, thanks for getting in touch. How can I help today?',
      businessHoursEnabled: true, afterHoursMessage: "We're closed right now, but I can take a message for the team.",
      escalation: { sip_uri: '', trigger_phrases: ['speak to a person', 'speak to a manager', 'human'] },
      tools: [
        { name: 'create_ticket', description: 'Raise a support ticket.', parameters: [{ name: 'subject', type: 'string', description: 'Short summary', required: true }], handler: { type: 'builtin', builtinName: 'create_ticket' } },
        { name: 'handoff_to_human', description: 'Pass the customer to a team member.', parameters: [{ name: 'reason', type: 'string', description: 'Why', required: true }], handler: { type: 'builtin', builtinName: 'handoff_to_human' } },
      ] as any,
    },
  });
  const sales = await db.agent.create({
    data: {
      accountId, isSample: true, name: 'Sales caller', channels: ['VOICE'],
      systemPrompt: 'You call leads from campaigns, check interest and save interested callers as leads.',
      firstMessage: 'Hi, this is the store calling about our spring promotion. Is now a good time?',
    },
  });

  await db.keywordReply.createMany({
    data: [
      { accountId, agentId: frontDesk.id, keyword: 'HOURS', reply: 'Monday to Friday 08:00 to 17:00, Saturday 08:00 to 13:00. Closed on Sundays.', hits: 41 },
      { accountId, agentId: frontDesk.id, keyword: 'DELIVERY', reply: 'We deliver across Gauteng on weekdays. Free on orders over R500, otherwise R65.', hits: 27 },
    ],
  });

  // 30 days of calls, busier mid-morning and on weekdays.
  const calls: { createdAt: Date; agentId: string; fromNumber: string; line: [string, string, string]; durationMin: number; escalated: boolean }[] = [];
  for (let d = 29; d >= 0; d--) {
    const date = new Date(now - d * DAY);
    const weekday = date.getDay() !== 0 && date.getDay() !== 6;
    const count = weekday ? 3 + ((d * 7) % 5) : (d % 3);
    for (let k = 0; k < count; k++) {
      const hour = [8, 9, 9, 10, 10, 11, 12, 14, 15, 16][(d + k * 3) % 10];
      // South African time (UTC+2), whatever the server's own zone is.
      const at = new Date(date); at.setUTCHours(hour - 2, (k * 17 + d * 5) % 60, 0, 0);
      if (at.getTime() > now) continue;
      const line = CALL_LINES[(d + k) % CALL_LINES.length];
      calls.push({
        createdAt: at, agentId: (d + k) % 6 === 0 ? sales.id : frontDesk.id,
        fromNumber: '+' + PEOPLE[(d + k) % PEOPLE.length][1], line,
        durationMin: Math.round((1.2 + ((d * 13 + k * 7) % 40) / 10) * 10) / 10,
        escalated: line[0].includes('manager'),
      });
    }
  }
  // Written in a few bulk inserts (ids made here so transcripts and tickets can
  // point at their rows): one row at a time ran past the serverless time limit.
  const callRows: any[] = [], transcriptRows: any[] = [], ticketRows: any[] = [];
  let refunds = 0;
  for (const [n, c] of calls.entries()) {
    const id = randomUUID();
    const callSid = `SAMPLE${accountId.slice(-6)}${n}`;
    const total = Math.round(c.durationMin * 0.98 * 100) / 100;
    callRows.push({
      id, accountId, agentId: c.agentId, isSample: true, callSid,
      fromNumber: c.fromNumber, toNumber: '+27870000000', durationMin: c.durationMin, escalated: c.escalated, createdAt: c.createdAt,
      costBreakdown: { total_cost_zar: total, provider_cost_zar: Math.round(total * 0.6 * 100) / 100, platform_fee_zar: Math.round(total * 0.4 * 100) / 100 },
    });
    transcriptRows.push({
      callId: id,
      turns: [
        { role: 'assistant', text: 'Hi, thanks for calling. How can I help today?', t: c.createdAt.getTime() },
        { role: 'user', text: c.line[0], t: c.createdAt.getTime() + 6000 },
        { role: 'assistant', text: c.line[1], t: c.createdAt.getTime() + 11000 },
        ...(c.line[2] ? [{ role: 'user', text: c.line[2], t: c.createdAt.getTime() + 19000 }] : []),
      ],
    });
    if (c.line[0].includes('charged twice') && refunds < 3 && n % 2 === 0) {
      refunds++;
      ticketRows.push({ accountId, isSample: true, callSid, name: PEOPLE[n % PEOPLE.length][0], phone: c.fromNumber, subject: 'Refund for a double charge', description: 'Two card payments of R1,240 for one order.', priority: 'HIGH', createdAt: c.createdAt });
    }
  }

  const convoRows: any[] = [];
  for (const [n, t] of CHAT_THREADS.entries()) {
    const [name, wa] = PEOPLE[(n * 5) % PEOPLE.length];
    const at = now - (n * 3 + 1) * 3_600_000;
    const id = randomUUID();
    convoRows.push({
      id, accountId, agentId: frontDesk.id, isSample: true, channel: t.channel,
      externalContactId: t.channel === 'WHATSAPP' ? wa : `sess_sample_${n}_${accountId.slice(-6)}`,
      turns: t.text.map((text, k) => ({ role: k % 2 === 0 ? 'user' : 'assistant', text, t: at + k * 40_000 })),
      status: t.status, handoffReason: t.reason ?? null, handedOffAt: t.status === 'HUMAN' ? new Date(at + 40_000) : null,
      createdAt: new Date(at), updatedAt: new Date(at + 40_000 * t.text.length),
    });
    if (t.status === 'HUMAN') {
      ticketRows.push({
        accountId, isSample: true, conversationId: id, name, phone: t.channel === 'WHATSAPP' ? `+${wa}` : null,
        subject: `${t.channel === 'WHATSAPP' ? 'WhatsApp' : 'Web chat'} handover: ${t.reason}`, description: t.reason, createdAt: new Date(at + 40_000),
      });
    }
  }

  await db.call.createMany({ data: callRows });
  await db.transcript.createMany({ data: transcriptRows });
  await db.conversation.createMany({ data: convoRows });
  await db.supportTicket.createMany({ data: ticketRows });

  await db.lead.createMany({
    data: [
      { accountId, isSample: true, name: 'Lerato Dlamini', phone: '+27721234504', stage: 'qualified', notes: 'Wants a quote for three units.' },
      { accountId, isSample: true, name: 'Kagiso Molefe', phone: '+27791234507', stage: 'contacted', notes: 'Interested in the spring promotion.' },
      { accountId, isSample: true, name: 'Zanele Mthembu', phone: '+27651234512', stage: 'new', notes: 'Asked about accounts on 30-day terms.' },
    ],
  });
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
