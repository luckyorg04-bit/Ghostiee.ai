import http from 'node:http';
import { getProviderStatus, providerRegistry } from './providers/registry.mjs';

const PORT = Number(process.env.PORT || 8787);
const allowedModes = new Set(['Auto', 'Normal', 'Image', 'Video', 'Deep Research', 'Voice']);

function send(res, status, payload) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new Error('Request body too large');
  }
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, { ok: true, service: 'ghostiee-api', version: '1.0.0' });
  }
  if (req.method === 'GET' && url.pathname === '/v1/status') {
    return send(res, 200, { app: 'Ghostiee', modes: [...allowedModes], providers: getProviderStatus() });
  }
  if (req.method === 'POST' && url.pathname === '/v1/chat') {
    let body;
    try { body = await readJson(req); } catch (error) { return send(res, 400, { error: error.message }); }
    if (!body || typeof body.message !== 'string' || !body.message.trim()) return send(res, 422, { error: 'A non-empty message is required.' });
    const mode = allowedModes.has(body.mode) ? body.mode : 'Auto';
    const providerKey = mode === 'Image' ? 'image' : mode === 'Video' ? 'video' : mode === 'Voice' ? 'voice' : mode === 'Deep Research' ? 'research' : 'chat';
    const provider = providerRegistry[providerKey];
    if (!provider) return send(res, 503, { error: 'AI service is not configured yet.', code: 'PROVIDER_NOT_CONFIGURED', mode });
    try {
      const result = await provider.run({ message: body.message, conversationId: body.conversationId || null });
      return send(res, 200, { result });
    } catch (error) {
      return send(res, 502, { error: 'The AI service could not complete this request.' });
    }
  }
  return send(res, 404, { error: 'Not found' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Ghostiee API listening on ${PORT}`);
});
