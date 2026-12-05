/** South Africa's official written languages an agent can answer in. */
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'zu', label: 'isiZulu' },
  { code: 'xh', label: 'isiXhosa' },
  { code: 'af', label: 'Afrikaans' },
  { code: 'nso', label: 'Sepedi' },
  { code: 'tn', label: 'Setswana' },
  { code: 'st', label: 'Sesotho' },
  { code: 'ts', label: 'Xitsonga' },
  { code: 'ss', label: 'siSwati' },
  { code: 've', label: 'Tshivenda' },
  { code: 'nr', label: 'isiNdebele' },
] as const;

export const languageLabel = (code: string) => LANGUAGES.find((l) => l.code === code)?.label ?? 'English';

/** Added to the agent's instructions. Chats can follow the customer; calls stay in the agent's language. */
export function languageInstruction(code: string, matchCustomer: boolean, channel: 'chat' | 'voice') {
  const main = languageLabel(code);
  if (channel === 'chat' && matchCustomer) {
    return `\n\nLanguage: reply in the language the customer writes in, including any South African language. If unsure, use ${main}.`;
  }
  return code === 'en' ? '' : `\n\nLanguage: always reply in ${main}.`;
}
