'use client';

import { useState } from 'react';
import { LANGUAGES } from '@/lib/languages';
import { AgentFormValues } from '@/types/agent';
import { LLM_PROVIDERS } from '@/lib/llmProviders';

export default function AgentForm({
  action,
  initialValues,
  knowledgeBases = [],
}: {
  action: (formData: FormData) => Promise<void>;
  initialValues?: Partial<AgentFormValues>;
  knowledgeBases?: { id: string; name: string }[];
}) {
  const [businessHoursEnabled, setBusinessHoursEnabled] = useState(initialValues?.businessHoursEnabled ?? false);

  return (
    <form action={action} className="space-y-5 max-w-2xl panel p-6">
      {initialValues?.id && <input type="hidden" name="id" defaultValue={initialValues.id} />}

      <Field label="Agent name">
        <input
          name="name" required defaultValue={initialValues?.name}
          className="w-full border px-3 py-2"
          placeholder="e.g. Front Desk Assistant"
        />
      </Field>

      <Field label="System prompt" hint="Defines the agent's personality, goals, and boundaries.">
        <textarea
          name="systemPrompt" required rows={6} defaultValue={initialValues?.systemPrompt}
          className="w-full border px-3 py-2 font-mono text-sm"
          placeholder="You are a helpful customer service agent for..."
        />
      </Field>

      <Field label="First message" hint="What the agent says the instant a call connects.">
        <input
          name="firstMessage" defaultValue={initialValues?.firstMessage}
          className="w-full border px-3 py-2"
          placeholder="Hi, thanks for calling — how can I help today?"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="AI provider" hint="Used for calls, WhatsApp and web chat.">
          <select
            name="llmProvider" defaultValue={initialValues?.llmProvider ?? 'groq'}
            className="w-full border px-3 py-2"
          >
            {Object.entries(LLM_PROVIDERS).map(([key, p]) => (
              <option key={key} value={key}>{p.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Model" hint="Leave blank for the provider's default.">
          <input
            name="llmModel" defaultValue={initialValues?.llmModel}
            className="w-full border px-3 py-2 font-mono text-sm"
            placeholder="llama-3.3-70b-versatile"
          />
        </Field>
      </div>

      <Field label="Cartesia voice ID" hint="Paste a voice ID from your Cartesia voice library.">
        <input
          name="ttsVoiceId" defaultValue={initialValues?.ttsVoiceId}
          className="w-full border px-3 py-2"
          placeholder="e.g. 79a125e8-cd45-4c13-8a67-188112f4dd22"
        />
      </Field>

      <Field label="Escalation SIP URI" hint="Where a warm transfer is routed when triggered.">
        <input
          name="escalationSipUri" defaultValue={initialValues?.escalationSipUri}
          className="w-full border px-3 py-2"
          placeholder="sip:support@yourpbx.co.za"
        />
      </Field>

      <Field label="Escalation trigger phrases" hint="Comma-separated. Any match hands the call, WhatsApp or web chat to a person.">
        <input
          name="escalationTriggerPhrases" defaultValue={initialValues?.escalationTriggerPhrases}
          className="w-full border px-3 py-2"
          placeholder="speak to a person, this is urgent, cancel my account"
        />
      </Field>

      <Field label="Knowledge base" hint={knowledgeBases.length ? 'The agent can search this on demand and gets a small excerpt upfront.' : 'None yet — create one under Knowledge bases first.'}>
        <select
          name="knowledgeBaseId" defaultValue={initialValues?.knowledgeBaseId ?? ''}
          className="w-full border px-3 py-2"
        >
          <option value="">None</option>
          {knowledgeBases.map((kb) => (
            <option key={kb.id} value={kb.id}>{kb.name}</option>
          ))}
        </select>
      </Field>

      <div>
        <span className="block text-sm font-medium text-ink-soft mb-2">Channels</span>
        <div className="flex gap-4 text-sm">
          {(['VOICE', 'WHATSAPP', 'WEBCHAT'] as const).map((channel) => (
            <label key={channel} className="flex items-center gap-1.5">
              <input
                type="checkbox" name="channels" value={channel}
                defaultChecked={initialValues?.channels?.includes(channel) ?? channel === 'VOICE'}
              />
              {channel === 'VOICE' ? 'Voice' : channel === 'WHATSAPP' ? 'WhatsApp' : 'Web chat'}
            </label>
          ))}
        </div>
        <span className="block text-xs text-ink-muted mt-1">
          WhatsApp needs a number attached under Numbers; web chat needs the embed snippet under Widget.
        </span>
      </div>

      <div>
        <label className="block">
          <span className="block text-sm font-medium text-ink-soft mb-1">Language</span>
          <select name="language" defaultValue={initialValues?.language ?? 'en'} className="w-full border px-3 py-2 sm:w-64">
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </label>
        <label className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" name="matchCustomerLanguage" defaultChecked={initialValues?.matchCustomerLanguage ?? true} />
          On WhatsApp and web chat, reply in the language the customer writes in
        </label>
        <span className="block text-xs text-ink-muted mt-1">Calls always use the agent’s language, and callers’ speech is currently transcribed as English, so for phone agents keep English unless you’ve tested a call.</span>
      </div>

      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-ink-soft">
          <input type="checkbox" name="recordCalls" defaultChecked={initialValues?.recordCalls ?? false} />
          Record calls
        </label>
        <span className="block text-xs text-ink-muted mt-1">
          Both sides are recorded and can be played back on the call. Tell callers in the greeting, for example “This call is recorded for quality.”
        </span>
      </div>

      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-ink-soft mb-2">
          <input
            type="checkbox" name="businessHoursEnabled"
            checked={businessHoursEnabled}
            onChange={(e) => setBusinessHoursEnabled(e.target.checked)}
          />
          Business hours
        </label>

        <span className="block text-xs text-ink-muted -mt-1 mb-2">Outside these hours the agent still answers, but handovers wait for the morning instead of transferring calls or alerting a live team.</span>
        {businessHoursEnabled && (
          <div className="space-y-3 bg-canvas border border-line rounded-xl p-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs text-ink-muted mb-1">Open (SA time)</span>
                <input
                  name="businessHoursStart" type="time"
                  defaultValue={initialValues?.businessHoursStart ?? '08:00'}
                  className="w-full border px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-ink-muted mb-1">Close (SA time)</span>
                <input
                  name="businessHoursEnd" type="time"
                  defaultValue={initialValues?.businessHoursEnd ?? '17:00'}
                  className="w-full border px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div>
              <span className="block text-xs text-ink-muted mb-1.5">Open on</span>
              <div className="flex flex-wrap gap-2">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => (
                  <label key={day} className="vh-day">
                    <input type="checkbox" name="businessDays" value={String(i + 1)}
                      defaultChecked={(initialValues?.businessDays ?? '1,2,3,4,5').split(',').includes(String(i + 1))} />
                    <span>{day}</span>
                  </label>
                ))}
              </div>
              <span className="block text-xs text-ink-muted mt-1.5">Closed days and public holidays for the whole workspace are set under Hours and alerts in the sidebar.</span>
            </div>
            <label className="block">
              <span className="block text-xs text-ink-muted mb-1">After-hours greeting (calls)</span>
              <textarea
                name="afterHoursMessage" rows={2}
                defaultValue={initialValues?.afterHoursMessage}
                className="w-full border px-3 py-2 text-sm"
                placeholder="Thanks for calling — we're closed right now, but I can take a message and have the team call you back first thing."
              />
            </label>
          </div>
        )}
      </div>

      <button type="submit" className="btn-primary">
        Save agent
      </button>
    </form>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-ink-soft mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-muted mt-1">{hint}</span>}
    </label>
  );
}
