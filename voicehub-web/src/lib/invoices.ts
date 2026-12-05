import { PlanTier, Prisma } from '@prisma/client';
import { db } from './db';

/**
 * Creates an invoice numbered VH-YYYYMM-0001, counting this month's invoices
 * across all workspaces. A number taken at the same moment moves on to the
 * next; a PayFast payment already on file returns null.
 */
export async function createInvoice(data: Omit<Prisma.InvoiceUncheckedCreateInput, 'number'> & { plan: PlanTier }) {
  const issued = new Date();
  const month = `${issued.getFullYear()}${String(issued.getMonth() + 1).padStart(2, '0')}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const count = await db.invoice.count({ where: { number: { startsWith: `VH-${month}-` } } });
    try {
      return await db.invoice.create({ data: { ...data, number: `VH-${month}-${String(count + 1 + attempt).padStart(4, '0')}` } });
    } catch (err: any) {
      if (err?.code !== 'P2002') throw err;
      if (data.payfastPaymentId && await db.invoice.findUnique({ where: { payfastPaymentId: data.payfastPaymentId } })) return null;
    }
  }
  console.error('[invoices] could not number an invoice', { accountId: data.accountId });
  return null;
}
