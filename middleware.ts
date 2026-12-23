// Vercel Routing Middleware for https://securityreports.vercel.app.
//
// Vercel hosts only the web app. Every /api request is proxied, on the same
// origin, to the API running in the Docker stack on the server PC (reached
// through its Cloudflare Tunnel host name). Same origin means the session
// cookie (SameSite=Strict) and passkeys work with no CORS.
//
// API_ORIGIN is a Vercel environment variable (Project > Settings >
// Environment Variables), for example https://api.example.com. Until it is
// set, /api answers 503 with the code API_NOT_CONFIGURED.
export const config = { matcher: '/api/:path*' };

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
  return new Response(null, { headers: { 'x-middleware-rewrite': origin + url.pathname + url.search } });
}
