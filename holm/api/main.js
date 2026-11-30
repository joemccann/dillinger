// Private Holm v1 handler. Drafts never pass through this endpoint.
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization', 'X-Content-Type-Options': 'nosniff' };

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api/session') {
      if (pathname === '/api' || pathname.startsWith('/api/')) return new Response(null, {status: 404, headers});
      return env.holm.web.fetch(request);
    }
    if (request.method !== 'GET') return new Response(null, {status: 405, headers: {...headers, Allow: 'GET'}});
    const member = env.holm.auth.getMember();
    // Return only the node-provided avatar, never the member record, tokens or contact details.
    return Response.json(member ? {signedIn: true, picture: member.picture || null} : {signedIn: false}, {headers});
  },
};
