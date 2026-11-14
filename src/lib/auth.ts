export const COOKIE = 'viva_auth';
export async function expectedToken() {
  const data = new TextEncoder().encode(`${process.env.AUTH_SECRET}:${process.env.APP_PASSCODE}`);
  const h = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
