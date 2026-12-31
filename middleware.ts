// Vercel Routing Middleware for https://securityreports.vercel.app.
//
// Vercel hosts only the web app. Every /api request is proxied, on the same
// origin, to the API running in the Docker stack on the server PC (reached
// through its Cloudflare Tunnel host name). Same origin means the session
// cookie (SameSite=Strict) and passkeys work with no CORS.
//
// Environment variables (Vercel: Project > Settings > Environment Variables):
//   API_ORIGIN      the API's public origin, e.g. https://api.example.com.
//                   Until it is set, /api answers 503 API_NOT_CONFIGURED.
//   SECURITY_REPORT_PROXY_KEY  the same random key as the server's SECURITY_REPORT_PROXY_KEY. With it
//                   the visitor's address is passed on (X-Security-Report-Client-Ip), so
//                   lockout, rate limits, sessions and the audit log see the
//                   visitor rather than Vercel. Caddy trusts that header only
//                   together with the key (backend deploy/Caddyfile).
export const config = { matcher: '/api/:path*' };

// Headers only this middleware may set: anything a visitor sends under these
// names is dropped first.
const KEY_HEADER = 'x-security-report-proxy-key';
const IP_HEADER = 'x-security-report-client-ip';

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6 = /^[0-9a-f:.]{2,45}$/i;

/** The visitor's address as Vercel's edge saw it (Vercel overwrites these headers). */
function visitorIp(request: Request): string | null {
  const ip = (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? '').trim();
  return IPV4.test(ip) || (ip.includes(':') && IPV6.test(ip)) ? ip : null;
}

export default function middleware(request: Request): Response {
  const origin = (process.env.API_ORIGIN ?? '').trim().replace(/\/+$/, '');
  if (!/^https:\/\/[^/]+$/.test(origin)) {
    // Same envelope as the API's errors, so the app shows the message for the code.
    return new Response(JSON.stringify({ rCode: 503, rObj: {}, rMsg: ['API_NOT_CONFIGURED'] }), {
      status: 503,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  }

  const url = new URL(request.url);
  // Proxy (not redirect): the browser stays on this origin.
  const out = new Headers({ 'x-middleware-rewrite': origin + url.pathname + url.search });

  // The request headers sent upstream: the visitor's own, minus ours, plus ours
  // set here. (Vercel's middleware protocol: list every header to send in
  // x-middleware-override-headers, each value in x-middleware-request-<name>.)
  const upstream = new Headers(request.headers);
  upstream.delete(KEY_HEADER);
  upstream.delete(IP_HEADER);
  const key = (process.env.SECURITY_REPORT_PROXY_KEY ?? '').trim();
  const ip = visitorIp(request);
  if (key.length >= 32 && ip) {
    upstream.set(KEY_HEADER, key);
    upstream.set(IP_HEADER, ip);
  }
  const names: string[] = [];
  upstream.forEach((value, name) => {
    names.push(name);
    out.set(`x-middleware-request-${name}`, value);
  });
  out.set('x-middleware-override-headers', names.join(','));
  return new Response(null, { headers: out });
}
