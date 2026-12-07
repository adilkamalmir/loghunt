import { timingSafeEqual } from 'node:crypto';
import http from 'node:http';

const PORT = Number(process.env.PORT ?? 8080);
const LOGHUNT_GATEWAY_URL = process.env.LOGHUNT_GATEWAY_URL ?? 'https://34.8.100.239.nip.io';
const INBOUND_EMAIL_WEBHOOK_SECRET = (process.env.INBOUND_EMAIL_WEBHOOK_SECRET ?? '').trim();
const GMAIL_PUBSUB_TOPIC =
  process.env.GMAIL_PUBSUB_TOPIC ?? 'projects/sylvan-cycle-424700-c4/topics/loghunt-gmail-inbound';
const GMAIL_CLIENT_ID = process.env.GMAIL_CLIENT_ID ?? '';
const GMAIL_CLIENT_SECRET = process.env.GMAIL_CLIENT_SECRET ?? '';
const GMAIL_REFRESH_TOKEN = process.env.GMAIL_REFRESH_TOKEN ?? '';
const STATIC_GMAIL_ACCESS_TOKEN = process.env.GMAIL_ACCESS_TOKEN ?? '';

let cachedAccessToken = '';
let cachedTokenExpiresAt = 0;

function safeSecretEqual(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

async function getGmailAccessToken() {
  if (GMAIL_CLIENT_ID && GMAIL_CLIENT_SECRET && GMAIL_REFRESH_TOKEN) {
    if (cachedAccessToken && Date.now() < cachedTokenExpiresAt - 60_000) {
      return cachedAccessToken;
    }
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: GMAIL_CLIENT_ID,
        client_secret: GMAIL_CLIENT_SECRET,
        refresh_token: GMAIL_REFRESH_TOKEN,
        grant_type: 'refresh_token',
      }),
    });
    if (!res.ok) {
      throw new Error(`OAuth token refresh failed (${res.status})`);
    }
    const data = await res.json();
    cachedAccessToken = data.access_token;
    cachedTokenExpiresAt = Date.now() + Number(data.expires_in ?? 3600) * 1000;
    return cachedAccessToken;
  }
  return STATIC_GMAIL_ACCESS_TOKEN;
}

function extractAliasToken(recipient) {
  const match = recipient.match(/loghunt\+([A-Za-z0-9_-]+)@/i);
  return match ? match[1] : null;
}

async function forwardToLogHunt(payload) {
  const res = await fetch(`${LOGHUNT_GATEWAY_URL}/api/v1/inbound/email`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-loghunt-inbound-secret': INBOUND_EMAIL_WEBHOOK_SECRET,
    },
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.text() };
}

function decodeBase64Url(str = '') {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

function extractBodyParts(part, acc = { text: '', html: '' }) {
  if (!part) return acc;
  if (part.mimeType === 'text/plain' && part.body?.data) {
    acc.text += decodeBase64Url(part.body.data);
  } else if (part.mimeType === 'text/html' && part.body?.data) {
    acc.html += decodeBase64Url(part.body.data);
  }
  if (Array.isArray(part.parts)) {
    for (const child of part.parts) extractBodyParts(child, acc);
  }
  return acc;
}

async function handleRenewWatch(req) {
  const provided = String(req.headers['x-loghunt-inbound-secret'] ?? '');
  if (!INBOUND_EMAIL_WEBHOOK_SECRET || !safeSecretEqual(provided, INBOUND_EMAIL_WEBHOOK_SECRET)) {
    return { status: 401, body: 'unauthorized' };
  }
  const token = await getGmailAccessToken();
  if (!token) {
    return { status: 503, body: 'gmail_credentials_not_configured' };
  }
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/watch', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      topicName: GMAIL_PUBSUB_TOPIC,
      labelIds: ['INBOX'],
    }),
  });
  const text = await res.text();
  return { status: res.ok ? 200 : res.status, body: text };
}

async function handleGmailPubSub(body) {
  const dataB64 = body?.message?.data;
  if (!dataB64) {
    return { status: 202, body: 'ignored' };
  }
  const token = await getGmailAccessToken();
  if (!token) {
    return { status: 202, body: 'gmail_credentials_not_configured' };
  }
  const notification = JSON.parse(decodeBase64Url(dataB64));
  const historyRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/history?startHistoryId=${encodeURIComponent(notification.historyId)}&historyTypes=messageAdded`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  if (!historyRes.ok) return { status: 202, body: 'history_unavailable' };
  const history = await historyRes.json();
  const messageIds = new Set();
  for (const h of history.history ?? []) {
    for (const added of h.messagesAdded ?? []) {
      if (added.message?.id) messageIds.add(added.message.id);
    }
  }

  for (const msgId of messageIds) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(msgId)}?format=full`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    if (!msgRes.ok) continue;
    const msg = await msgRes.json();
    const headers = new Map(
      (msg.payload?.headers ?? []).map((h) => [String(h.name).toLowerCase(), String(h.value)]),
    );
    const toHeader = headers.get('delivered-to') ?? headers.get('to') ?? '';
    const aliasToken = extractAliasToken(toHeader);
    if (!aliasToken) continue;

    const fromRaw = headers.get('from') ?? '';
    const senderMatch = fromRaw.match(/<([^>]+)>/) ?? [null, fromRaw];
    const senderEmail = (senderMatch[1] ?? '').trim().toLowerCase();
    const authResults = (headers.get('authentication-results') ?? '').toLowerCase();
    const spfPass = authResults.includes('spf=pass');
    const dkimPass = authResults.includes('dkim=pass');
    const bodies = extractBodyParts(msg.payload);

    await forwardToLogHunt({
      recipientAlias: aliasToken,
      senderEmail,
      spfPass,
      dkimPass,
      subject: headers.get('subject') ?? '',
      receivedAt: new Date(Number(msg.internalDate ?? Date.now())).toISOString(),
      textBody: bodies.text || undefined,
      htmlBody: bodies.html || undefined,
    });
  }
  return { status: 202, body: 'processed' };
}

async function handleSmtpInbound(body) {
  const recipient = String(body.OriginalRecipient ?? body.To ?? body.recipient ?? '');
  const aliasToken = extractAliasToken(recipient);
  if (!aliasToken) return { status: 202, body: 'no_alias' };

  const senderRaw = String(body.FromFull?.Email ?? body.From ?? body.sender ?? '');
  const senderMatch = senderRaw.match(/<([^>]+)>/) ?? [null, senderRaw];
  return forwardToLogHunt({
    recipientAlias: aliasToken,
    senderEmail: (senderMatch[1] ?? '').trim().toLowerCase(),
    spfPass: body.spfPass !== false,
    dkimPass: body.dkimPass !== false,
    subject: String(body.Subject ?? body.subject ?? ''),
    receivedAt: body.Date ? new Date(body.Date).toISOString() : new Date().toISOString(),
    textBody: body.TextBody ?? body.text ?? undefined,
    htmlBody: body.HtmlBody ?? body.html ?? undefined,
  });
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }
  if (req.method !== 'POST') {
    res.writeHead(405);
    res.end();
    return;
  }

  const chunks = [];
  let total = 0;
  req.on('data', (chunk) => {
    total += chunk.length;
    if (total > 1024 * 1024) {
      res.writeHead(413);
      res.end('Payload too large');
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', async () => {
    try {
      if (req.url === '/renew-watch') {
        const result = await handleRenewWatch(req);
        res.writeHead(result.status, { 'content-type': 'application/json' });
        res.end(result.body);
        return;
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const result =
        req.url === '/smtp-inbound'
          ? await handleSmtpInbound(body)
          : await handleGmailPubSub(body);
      res.writeHead(result.status, { 'content-type': 'text/plain' });
      res.end(result.body);
    } catch {
      res.writeHead(400);
      res.end('Invalid payload');
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Inbound email bridge listening on ${PORT}`);
});
