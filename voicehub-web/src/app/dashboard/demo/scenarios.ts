export const CALL_LINES: [string, string, string][] = [
  ['When does my order arrive?', 'Your order left our Midrand depot this morning and arrives tomorrow before 17:00.', 'Perfect, thank you.'],
  ['Are you open on Saturday?', 'Yes, Saturdays from 08:00 to 13:00. We are closed on Sundays and public holidays.', 'Great, I will come in then.'],
  ['I was charged twice for my order.', 'I can see two payments of R1,240. I have raised a refund ticket and our accounts team will call you today.', 'Thanks.'],
  ['Do you deliver to Soshanguve?', 'We do, on Tuesdays and Fridays, and delivery is free on orders over R500.', 'Okay, I will order before Friday.'],
  ['Can I speak to a manager please?', 'Of course. I am transferring you to a manager now with a summary of your call.', ''],
];

// The sales caller's outbound follow-up, so it never answers support questions.
export const SALES_LINE: [string, string, string] = [
  'Hello, who is calling?',
  'Hi, it is Gauteng Homeware following up on the spring promotion you asked about. Would you like a quote?',
  'Yes please, for three units.',
];

export const CHAT_THREADS: { text: string[]; status: 'AI' | 'HUMAN' | 'CLOSED'; reason?: string; channel: 'WHATSAPP' | 'WEBCHAT' }[] = [
  { channel: 'WHATSAPP', status: 'HUMAN', reason: 'Wants to cancel order 2264 that has already shipped', text: ['Hi, I need to cancel order 2264', 'Order 2264 left our depot yesterday, so I cannot cancel it myself. I am passing you to our team, who can arrange a return.'] },
  { channel: 'WHATSAPP', status: 'AI', text: ['Do you deliver to Soshanguve?', 'Yes, on Tuesdays and Fridays, and delivery is free on orders over R500.', 'Nice, thanks'] },
  { channel: 'WEBCHAT', status: 'HUMAN', reason: 'Asked for a quote on 40 units for a school', text: ['Can I get a bulk price for 40 units for our school?', 'Bulk orders over 20 units get a custom quote. I have passed this to our sales team and they will reply here shortly.'] },
  { channel: 'WEBCHAT', status: 'AI', text: ['What are your hours on Saturday?', 'Saturdays from 08:00 to 13:00. We are closed on Sundays.'] },
  { channel: 'WHATSAPP', status: 'CLOSED', text: ['Please send me a copy of my invoice', 'I have emailed invoice INV-3381 to the address on your account.', 'Got it'] },
  { channel: 'WHATSAPP', status: 'HUMAN', reason: 'Customer asked for a person', text: ['I want to speak to a person', 'I am passing you to one of our team members now. They will reply right here.'] },
  { channel: 'WEBCHAT', status: 'CLOSED', text: ['Can I return shoes without the box?', 'Unused items can be returned within 30 days with the slip. The box helps but is not required.'] },
];
