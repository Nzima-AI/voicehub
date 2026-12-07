import { db } from './db';
import type { CrmProvider } from './crmOptions';
import { encryptSecret, decryptSecret } from './secretCrypto';

export type ConnectionKind = 'shopify' | 'woocommerce' | 'google_calendar' | `crm_${CrmProvider}`;

export async function getConnection<C = Record<string, any>, S = Record<string, any>>(accountId: string, kind: ConnectionKind) {
  const row = await db.connection.findUnique({ where: { accountId_kind: { accountId, kind } } });
  if (!row) return null;
  return { id: row.id, label: row.label, config: row.config as C, secret: JSON.parse(decryptSecret(row.secret)) as S };
}

export async function saveConnection(accountId: string, kind: ConnectionKind, label: string, config: Record<string, unknown>, secret: Record<string, unknown>, createdBy: string | null) {
  const data = { label, config: config as any, secret: encryptSecret(JSON.stringify(secret)), createdBy };
  return db.connection.upsert({ where: { accountId_kind: { accountId, kind } }, create: { accountId, kind, ...data }, update: data });
}

export async function updateConnectionConfig(accountId: string, kind: ConnectionKind, config: Record<string, unknown>) {
  return db.connection.update({ where: { accountId_kind: { accountId, kind } }, data: { config: config as any } });
}
