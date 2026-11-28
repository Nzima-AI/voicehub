'use client';

import { useState } from 'react';
import { ToolParameter, ToolParamType } from '@/types/tool';

const EMPTY_PARAM: ToolParameter = { name: '', type: 'string', description: '', required: false };

/**
 * Serializes parameters + handler fields into hidden JSON inputs on submit
 * so the server action can parse a clean AgentToolConfig without needing a
 * client-side fetch — this stays a plain progressively-enhanced <form>.
 */
export default function ToolBuilder({ action }: { action: (formData: FormData) => Promise<void> }) {
  const [params, setParams] = useState<ToolParameter[]>([]);
  const [handlerType, setHandlerType] = useState<'builtin' | 'webhook' | 'static'>('webhook');

  function addParam() {
    setParams((p) => [...p, { ...EMPTY_PARAM }]);
  }

  function updateParam(index: number, field: keyof ToolParameter, value: string | boolean) {
    setParams((p) => p.map((param, i) => (i === index ? { ...param, [field]: value } : param)));
  }

  function removeParam(index: number) {
    setParams((p) => p.filter((_, i) => i !== index));
  }

  function handleSubmit(formData: FormData) {
    formData.set('parametersJson', JSON.stringify(params));
    return action(formData);
  }

  return (
    <form action={handleSubmit} className="space-y-5 max-w-2xl bg-white border border-slate-200 rounded-lg p-6">
      <Field label="Tool name" hint="What the LLM calls it — no spaces, e.g. check_order_status">
        <input
          name="name" required pattern="[a-z0-9_]+"
          className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono text-sm"
          placeholder="check_order_status"
        />
      </Field>

      <Field label="Description" hint="Tells the LLM when to use this tool — be specific.">
        <textarea
          name="description" required rows={2}
          className="w-full border border-slate-300 rounded-md px-3 py-2"
          placeholder="Looks up the current status of a customer's order given an order number."
        />
      </Field>

      <div>
        <span className="block text-sm font-medium text-slate-700 mb-2">Parameters</span>
        <div className="space-y-2">
          {params.map((param, i) => (
            <div key={i} className="flex gap-2 items-start bg-slate-50 border border-slate-200 rounded-md p-3">
              <input
                placeholder="name" value={param.name}
                onChange={(e) => updateParam(i, 'name', e.target.value)}
                className="border border-slate-300 rounded-md px-2 py-1 text-sm w-28 font-mono"
              />
              <select
                value={param.type}
                onChange={(e) => updateParam(i, 'type', e.target.value as ToolParamType)}
                className="border border-slate-300 rounded-md px-2 py-1 text-sm"
              >
                <option value="string">string</option>
                <option value="number">number</option>
                <option value="boolean">boolean</option>
              </select>
              <input
                placeholder="description" value={param.description}
                onChange={(e) => updateParam(i, 'description', e.target.value)}
                className="border border-slate-300 rounded-md px-2 py-1 text-sm flex-1"
              />
              <label className="flex items-center gap-1 text-xs text-slate-500 whitespace-nowrap">
                <input
                  type="checkbox" checked={param.required}
                  onChange={(e) => updateParam(i, 'required', e.target.checked)}
                />
                required
              </label>
              <button type="button" onClick={() => removeParam(i)} className="text-red-500 text-xs px-2">
                remove
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={addParam} className="text-sm text-teal-700 mt-2">
          + Add parameter
        </button>
      </div>

      <Field label="Handler">
        <select
          name="handlerType" value={handlerType}
          onChange={(e) => setHandlerType(e.target.value as any)}
          className="w-full border border-slate-300 rounded-md px-3 py-2"
        >
          <option value="webhook">Webhook — forward the call to my own URL</option>
          <option value="static">Static response — always return the same canned data</option>
          <option value="builtin">Built-in — use a VoiceHub-provided tool</option>
        </select>
      </Field>

      {handlerType === 'webhook' && (
        <Field label="Webhook URL" hint="Receives POST { tool, arguments, account_id, call_sid }; must respond with JSON within 5s.">
          <input
            name="webhookUrl" type="url" required
            className="w-full border border-slate-300 rounded-md px-3 py-2"
            placeholder="https://your-system.example.com/voicehub-webhook"
          />
        </Field>
      )}

      {handlerType === 'static' && (
        <Field label="Static JSON response" hint="Returned as-is every time this tool is called.">
          <textarea
            name="staticResponse" rows={3} required
            className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono text-sm"
            placeholder={'{ "hours": "Mon-Fri 8am-5pm" }'}
          />
        </Field>
      )}

      {handlerType === 'builtin' && (
        <Field label="Built-in tool">
          <select name="builtinName" className="w-full border border-slate-300 rounded-md px-3 py-2">
            <option value="create_lead">create_lead — save caller details as a CRM lead</option>
            <option value="mark_do_not_contact">mark_do_not_contact — stop calling this number (outbound campaigns)</option>
            <option value="create_ticket">create_ticket — raise a support ticket (inbound customer service)</option>
            <option value="handoff_to_human">handoff_to_human — pass the conversation or call to a team member</option>
          </select>
        </Field>
      )}

      <button type="submit" className="bg-teal-900 text-white rounded-md px-5 py-2 font-medium">
        Add tool
      </button>
    </form>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-700 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-400 mt-1">{hint}</span>}
    </label>
  );
}
