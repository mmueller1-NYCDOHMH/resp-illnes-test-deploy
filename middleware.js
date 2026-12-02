import { NextResponse } from 'next/server';

// HTTP Basic Auth for staging (Render web service). Off unless both
// STAGING_USER and STAGING_PASS are set, so local dev and agency builds are unaffected.
export function middleware(req) {
  const user = process.env.STAGING_USER;
  const pass = process.env.STAGING_PASS;
  if (!user || !pass) return NextResponse.next();

  const [scheme, encoded] = (req.headers.get('authorization') || '').split(' ');
  if (scheme === 'Basic' && encoded) {
    const decoded = atob(encoded);
    const i = decoded.indexOf(':');
    if (decoded.slice(0, i) === user && decoded.slice(i + 1) === pass) {
      return NextResponse.next();
    }
  }

  return new NextResponse('Authentication required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Staging", charset="UTF-8"' },
  });
}
