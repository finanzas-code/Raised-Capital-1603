// Función intermedia: guarda la clave de Moralis en el servidor (variable MORALIS_KEY de Vercel).
// Solo responde a usuarios con sesión de Firebase y solo a dos tipos de consulta fijos.
const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyBgSxu_dKZhWFQJnhh5U_lu5X19PJw3TkY'; // clave web de Firebase: es pública por diseño
const ALLOWED_EMAILS = ['finanzas@reental.co', 'informe-diario@reental.co', 'board@reental.co'];
const TOKENS = [
  '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', // USDT Polygon
  '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359', // USDC Polygon
];
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const CURSOR = /^[A-Za-z0-9+/=_.-]{1,2000}$/;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const key = process.env.MORALIS_KEY;
    if (!key) return res.status(500).json({ error: 'Falta la variable MORALIS_KEY en Vercel' });

    // 1) Solo usuarios con sesión válida de Firebase
    const idToken = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!idToken) return res.status(401).json({ error: 'Sin sesión' });
    const who = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }),
    });
    const whoData = await who.json();
    const email = (whoData.users && whoData.users[0] && whoData.users[0].email || '').toLowerCase();
    if (!who.ok || !ALLOWED_EMAILS.includes(email)) return res.status(403).json({ error: 'Usuario no autorizado' });

    // 2) Solo dos consultas posibles, construidas aquí (no es un proxy abierto)
    const { kind, address, token, cursor } = req.query;
    if (!ADDR.test(address || '')) return res.status(400).json({ error: 'Dirección no válida' });
    let url;
    if (kind === 'balance') {
      url = `https://deep-index.moralis.io/api/v2.2/${address}/erc20?chain=0x89`;
    } else if (kind === 'transfers') {
      if (!TOKENS.includes(String(token || '').toLowerCase())) return res.status(400).json({ error: 'Token no permitido' });
      if (cursor && !CURSOR.test(cursor)) return res.status(400).json({ error: 'Cursor no válido' });
      url = `https://deep-index.moralis.io/api/v2.2/${address}/erc20/transfers?chain=0x89&contract_addresses[]=${token}&limit=100${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`;
    } else {
      return res.status(400).json({ error: 'Consulta no válida' });
    }

    const r = await fetch(url, { headers: { accept: 'application/json', 'X-API-Key': key } });
    const text = await r.text();
    res.setHeader('Content-Type', 'application/json');
    res.status(r.status).send(text);
  } catch (e) {
    res.status(502).json({ error: 'Error en la función: ' + e.message });
  }
}
