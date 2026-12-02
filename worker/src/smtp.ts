// Minimal SMTP client for Gmail (port 587, STARTTLS, AUTH PLAIN) on Cloudflare Workers.
// Plain-text mail only. No attachments, no HTML.
import { connect } from 'cloudflare:sockets';

export interface SmtpConfig { user: string; pass: string; fromName: string }

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(s: string): string {
  let bin = '';
  for (const b of enc.encode(s)) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** RFC 2047 encode a header value only when it has non-ASCII characters. */
function headerValue(s: string): string {
  // eslint-disable-next-line no-control-regex
  return /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`;
}

function noCrlf(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').trim();
}

export async function sendGmail(cfg: SmtpConfig, to: string, subject: string, text: string): Promise<void> {
  let socket = connect({ hostname: 'smtp.gmail.com', port: 587 }, { secureTransport: 'starttls', allowHalfOpen: false });
  let reader = socket.readable.getReader();
  let writer = socket.writable.getWriter();
  let buf = '';

  async function readReply(): Promise<{ code: number; text: string }> {
    for (;;) {
      const lines = buf.split('\r\n');
      // A reply is complete when a line looks like "250 ..." (space after code), not "250-...".
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i]!) || /^\d{3}$/.test(lines[i]!)) {
          const full = lines.slice(0, i + 1).join('\n');
          buf = lines.slice(i + 1).join('\r\n');
          return { code: Number(lines[i]!.slice(0, 3)), text: full };
        }
      }
      const { value, done } = await reader.read();
      if (done) throw new Error('SMTP connection closed');
      buf += dec.decode(value, { stream: true });
    }
  }
  async function cmd(line: string, expect: number[]): Promise<void> {
    await writer.write(enc.encode(line + '\r\n'));
    const r = await readReply();
    if (!expect.includes(r.code)) throw new Error(`SMTP ${r.code}`);
  }

  try {
    const hello = await readReply();
    if (hello.code !== 220) throw new Error(`SMTP ${hello.code}`);
    await cmd('EHLO audio-twin-api.workers.dev', [250]);
    await cmd('STARTTLS', [220]);
    reader.releaseLock();
    writer.releaseLock();
    socket = socket.startTls({ expectedServerHostname: 'smtp.gmail.com' });
    reader = socket.readable.getReader();
    writer = socket.writable.getWriter();
    buf = '';
    await cmd('EHLO audio-twin-api.workers.dev', [250]);
    await cmd('AUTH PLAIN ' + b64(`\0${cfg.user}\0${cfg.pass}`), [235]);
    await cmd(`MAIL FROM:<${cfg.user}>`, [250]);
    await cmd(`RCPT TO:<${noCrlf(to)}>`, [250, 251]);
    await cmd('DATA', [354]);
    const body = text.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
    const msg =
      `From: ${headerValue(noCrlf(cfg.fromName))} <${cfg.user}>\r\n` +
      `To: <${noCrlf(to)}>\r\n` +
      `Subject: ${headerValue(noCrlf(subject))}\r\n` +
      `Date: ${new Date().toUTCString().replace('GMT', '+0000')}\r\n` +
      'MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' +
      (b64(body).match(/.{1,76}/g) ?? []).join('\r\n') + '\r\n.\r\n';
    await writer.write(enc.encode(msg));
    const r = await readReply();
    if (r.code !== 250) throw new Error(`SMTP ${r.code}`);
    await cmd('QUIT', [221]).catch(() => undefined);
  } finally {
    try { await writer.close(); } catch { /* ignore */ }
    try { await socket.close(); } catch { /* ignore */ }
  }
}
