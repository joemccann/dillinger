// Holm owns authentication and selects the private storage realm. No shared store is used.
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization', 'X-Content-Type-Options': 'nosniff' };
const json = (data, status = 200) => Response.json(data, {status, headers});
const limit = 512 * 1024; // Encoded UTF-8 bytes per private workspace, below the runtime body limit.
const collection = 'workspaces';
function validDocuments(docs) {
  return Array.isArray(docs) && docs.length > 0 && docs.length <= 200 &&
    docs.every(d => d && typeof d === 'object' && Object.keys(d).every(k => ['id','title','body','createdAt'].includes(k)) &&
      typeof d.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(d.id) && typeof d.title === 'string' && d.title.length <= 512 &&
      typeof d.body === 'string' && typeof d.createdAt === 'string' && d.createdAt.length <= 40 && Number.isFinite(Date.parse(d.createdAt))) &&
    new Set(docs.map(d => d.id)).size === docs.length;
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/session') {
      if (request.method !== 'GET') return new Response(null, {status:405, headers:{...headers, Allow:'GET'}});
      const member = env.holm.auth.getMember();
      return json(member ? {signedIn:true, memberId:member.id, picture:member.picture || null, logoutURL:env.holm.auth.getLogoutURL()} : {signedIn:false});
    }
    if (url.pathname !== '/api/workspace') {
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return json({},404);
      return env.holm.web.fetch(request);
    }
    const member = env.holm.auth.getMember();
    if (!member?.id) return json({},401);
    if (request.headers.get('X-Dillinger-Member') !== member.id) return json({},403);
    const ds = env.holm.app.member.ds;
    const key = {name:'library'};
    if (request.method === 'GET') {
      const row = ds.findOne(collection,key);
      return json({revision:row?.revision ?? 0, documents:row?.documents ?? []});
    }
    if (request.method !== 'PUT') return new Response(null,{status:405,headers:{...headers,Allow:'GET, PUT'}});
    if (request.headers.get('Origin') !== url.origin) return json({},403);
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return json({},415);
    if (Number(request.headers.get('Content-Length')) > limit) return json({},413);
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > limit) return json({},413);
    let input;
    try { input = JSON.parse(new TextDecoder().decode(bytes)); } catch { return json({},400); }
    if (!Number.isSafeInteger(input?.revision) || input.revision < 0 || !validDocuments(input.documents)) return json({},400);
    const revision = ds.transaction(tx => {
      const row = tx.findOne(collection,key);
      if ((row?.revision ?? 0) !== input.revision) return null;
      const next = {revision:input.revision + 1, documents:input.documents};
      if (row) tx.update(collection,{id:row.id},{$set:next});
      else tx.insert(collection,{...key,...next});
      return next.revision;
    });
    return revision === null ? json({},409) : json({revision});
  },
};
