import { NextRequest, NextResponse } from 'next/server';
import { RESOURCES, listResource, createResource, type Resource } from '@/lib/publicApi';

export const dynamic = 'force-dynamic';

const known = (r: string): r is Resource => (RESOURCES as string[]).includes(r);
const notFound = () => NextResponse.json({ error: `Unknown resource. Use one of: ${RESOURCES.join(', ')}.` }, { status: 404 });

export async function GET(req: NextRequest, { params }: { params: { resource: string } }) {
  return known(params.resource) ? listResource(req, params.resource) : notFound();
}

export async function POST(req: NextRequest, { params }: { params: { resource: string } }) {
  return known(params.resource) ? createResource(req, params.resource) : notFound();
}
