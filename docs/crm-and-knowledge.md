# CRM and company knowledge

Under **Settings → Integrations → CRM connections**, a workspace owner or admin can connect HubSpot, Salesforce, Microsoft Dynamics 365, Zoho CRM, Pipedrive, or a custom HTTPS webhook. Enter a test contact's email to verify the credentials and the lookup before saving. A connected CRM can be tested again or disconnected from the same panel.

Use a dedicated integration app or user with contact-read access. Salesforce uses a client credentials app with a run-as user. Dynamics uses an Entra client credentials app and a Dataverse application user. Zoho uses a regional Accounts URL and a refresh token. HubSpot uses a private app token. Pipedrive uses an API token from the selected company account.

## Company FAQs and products

In **Knowledge bases**, create or edit a base. Paste approved reference text or add a public HTTPS FAQ, product, or documentation page to the draft. Review the source text, save it, then select the knowledge base on the agent's edit page. The agent can search the base when answering questions. To update a page, replace its old text with a fresh import and save again. The import reads the page URL provided and supports HTML, plain text and Markdown.

## Microphone preview

An agent manager can test knowledge retrieval and the demo CRM in the voice preview. A workspace admin can also select a connected CRM. Ask the demo for case **DEMO-1042** for **sam@example.com**. The sample case is **In progress**. The native connectors check whether a contact matches an exact test email. The custom webhook can also return a case status. Connected CRM tools are available in the signed-in preview. Customer-facing CRM lookup needs a caller identity check before it can return private customer data.

## Custom CRM endpoint

VoiceUp sends an HTTPS POST to the configured endpoint and signs the unmodified JSON body with HMAC-SHA256 using the connection's signing secret. The hex signature is in the `X-VoiceHub-Tool-Signature` header. Verify it with a constant-time comparison, reject stale timestamps and duplicate request IDs, and use read-only credentials to query the CRM.

```json
{
  "operation": "lookup_case",
  "email": "sam@example.com",
  "reference": "DEMO-1042",
  "requestId": "8c9eb2e1-1ba1-431a-88d8-578d0a5bfc57",
  "timestamp": "2026-12-07T12:00:00.000Z"
}
```

For `lookup_contact`, check the exact email and return `{"found":true}` or `{"found":false}`. For `lookup_case`, match the email and reference on the same record, then return only the reference and status.

```json
{"found":true,"reference":"DEMO-1042","status":"In progress"}
```
