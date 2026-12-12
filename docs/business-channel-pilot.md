# Business channel pilot

1. Import product pages and FAQs under Knowledge bases. Attach the source to the agent and test one question the source answers and one it does not cover.
2. Enable web chat under the agent's Widget page. Choose the business color, use Test website chat, and paste the generated script before the closing body tag. Enable Website voice separately. Test the Talk to us link on mobile and desktop, including the greeting, a spoken interruption, and permission denial.
3. Enable the Create lead and Handoff tools as needed. In Settings → Developers, subscribe the CRM integration endpoint to `lead.created`. Verify signatures and deduplicate using the delivery ID. Submit a synthetic lead from the widget and confirm the lead is present in the CRM. Ask for a staff member and confirm the conversation enters the inbox and a staff reply appears in chat.
4. For a WhatsApp Business pilot, configure the Meta Cloud API and webhook in Settings → Setup, assign the registered business number to the agent, and enable its WhatsApp channel. Send an inbound product question and request a person. Confirm both the automated response and a staff reply arrive on the test phone.
5. For missed-call or after-hours routing, follow [the SIP setup](sip-inbound.md).
6. Track leads captured, booked appointments, completed handoffs, and conversations where the customer had to repeat information. Use Leads, Analytics, and conversation transcripts for the pilot review. Add another messaging channel when a business has a recurring workflow there.

Website voice opens in a separate browser tab and uses the existing live voice runtime. The public session has a three-minute limit and can search the attached knowledge base. Chat handles lead capture, CRM actions, booking, and staff takeover.
