'use client';

import { Printer } from '@phosphor-icons/react';

export default function PrintButton() {
  return <button type="button" className="btn-primary" onClick={() => window.print()}><Printer size={16} />Print or save as PDF</button>;
}
