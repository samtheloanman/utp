import { NextResponse } from 'next/server';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Maps the error codes the social database functions raise to API responses. */
export function rpcErrorResponse(error: { code?: string; message?: string }, context: string): NextResponse {
  switch (error.code) {
    case '28000':
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    case '42501':
      return NextResponse.json({ message: 'Not allowed' }, { status: 403 });
    case 'P0002':
      return NextResponse.json({ message: 'Not found' }, { status: 404 });
    case '55000':
      return NextResponse.json({ message: 'This item has already moved past that step' }, { status: 409 });
    case '54000':
      return NextResponse.json({ message: 'You are doing that too often. Try again later.' }, { status: 429 });
    case '22023':
      return NextResponse.json({ message: 'Invalid input' }, { status: 400 });
    default:
      console.error(`${context} failed`, { code: error.code });
      return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}

export async function readJsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
