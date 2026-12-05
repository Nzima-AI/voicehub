import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { PRICING_TIERS } from '@/lib/pricing';
import PrintButton from './PrintButton';

export const dynamic = 'force-dynamic';

const day = (d: Date) => d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });
const rand = (n: number) => `R${n.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function InvoicePage({ params }: { params: { invoiceId: string } }) {
  const ws = await getWorkspace();
  const invoice = await db.invoice.findFirst({
    where: { id: params.invoiceId, accountId: ws.accountId },
    include: { account: { select: { name: true } } },
  });
  if (!invoice) notFound();
  const plan = PRICING_TIERS.find((t) => t.tier === invoice.plan);

  return (
    <div className="max-w-3xl">
      <div className="vh-no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/billing" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={14} />Billing</Link>
        <PrintButton />
      </div>

      <article data-rise className="panel vh-invoice p-6 sm:p-10">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-ink-muted">Invoice</p>
            <h1 className="mt-1 text-2xl font-medium tracking-tight">{invoice.number}</h1>
            <p className="mt-1 text-sm text-ink-muted">Paid {day(invoice.createdAt)}</p>
          </div>
          <div className="text-sm sm:text-right">
            <p className="font-medium">VoiceHub by Nzima Solutions</p>
            <p className="text-ink-muted">hello@nzimasolutions.co.za</p>
          </div>
        </header>

        <dl className="mt-8 grid gap-4 border-t border-line pt-6 text-sm sm:grid-cols-2">
          <div><dt className="text-ink-muted">Billed to</dt><dd className="mt-0.5 font-medium">{invoice.account.name}</dd></div>
          <div><dt className="text-ink-muted">Period</dt><dd className="mt-0.5 font-medium">{day(invoice.periodStart)} to {day(invoice.periodEnd)}</dd></div>
          {invoice.payfastPaymentId && <div><dt className="text-ink-muted">PayFast payment</dt><dd className="mt-0.5 font-medium">{invoice.payfastPaymentId}</dd></div>}
        </dl>

        <table className="data-table mt-8">
          <thead><tr><th>Description</th><th className="text-right">Amount</th></tr></thead>
          <tbody>
            <tr>
              <td>VoiceHub {plan?.label ?? invoice.plan} plan, one month{plan?.includedMinutes ? `, ${plan.includedMinutes.toLocaleString('en-ZA')} call minutes included` : ''}</td>
              <td className="text-right tabular-nums">{rand(invoice.amountZar)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr><th className="text-right">Total paid</th><th className="text-right tabular-nums">{rand(invoice.amountZar)}</th></tr>
          </tfoot>
        </table>

        <p className="mt-8 text-xs text-ink-muted">Paid by card through PayFast. Keep this page for your records; it can be opened again from Billing at any time.</p>
      </article>
    </div>
  );
}
