const express = require('express');
const app = express();
app.use(express.json());

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const CHAT_ID = process.env.CHAT_ID;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || '';

// ─── Enviar mensaje a Telegram ───────────────────────────────────────────────
async function sendTelegram(message) {
  const url = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: CHAT_ID,
      text: message,
      parse_mode: 'HTML',
    }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(JSON.stringify(data));
  return data;
}

// ─── Formatear alerta de TradingView ─────────────────────────────────────────
function formatAlert(body) {
  const now = new Date().toLocaleString('es-MX', { timeZone: 'America/Mexico_City' });

  // Si llega como string plano
  if (typeof body === 'string' || body.message) {
    const msg = body.message || body;
    return `📊 <b>Alerta TradingView</b>\n\n${msg}\n\n🕐 <i>${now}</i>`;
  }

  // Si llega como JSON estructurado
  const {
    ticker, action, price, strategy,
    interval, exchange, comment, ...rest
  } = body;

  let lines = [`📊 <b>Alerta TradingView</b>`];
  if (ticker)    lines.push(`\n🔷 <b>Par:</b> ${ticker}`);
  if (exchange)  lines.push(`🏦 <b>Exchange:</b> ${exchange}`);
  if (interval)  lines.push(`⏱ <b>Temporalidad:</b> ${interval}`);
  if (action) {
    const emoji = action.toUpperCase().includes('BUY')  ? '🟢' :
                  action.toUpperCase().includes('SELL') ? '🔴' :
                  action.toUpperCase().includes('LONG') ? '🟢' :
                  action.toUpperCase().includes('SHORT')? '🔴' : '⚡';
    lines.push(`${emoji} <b>Señal:</b> ${action.toUpperCase()}`);
  }
  if (price)     lines.push(`💰 <b>Precio:</b> ${price}`);
  if (strategy)  lines.push(`📈 <b>Estrategia:</b> ${strategy}`);
  if (comment)   lines.push(`💬 <b>Comentario:</b> ${comment}`);

  // Campos extra
  const extraKeys = Object.keys(rest);
  if (extraKeys.length) {
    lines.push('');
    extraKeys.forEach(k => lines.push(`• <b>${k}:</b> ${rest[k]}`));
  }

  lines.push(`\n🕐 <i>${now}</i>`);
  return lines.join('\n');
}

// ─── Webhook principal ────────────────────────────────────────────────────────
app.post('/webhook', async (req, res) => {
  try {
    // Validar secret opcional
    const secret = req.headers['x-webhook-secret'] || req.query.secret || '';
    if (WEBHOOK_SECRET && secret !== WEBHOOK_SECRET) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const body = req.body;
    console.log('📩 Alerta recibida:', JSON.stringify(body));

    const message = formatAlert(body);
    await sendTelegram(message);

    res.json({ ok: true, message: 'Alerta enviada a Telegram' });
  } catch (err) {
    console.error('❌ Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    status: '✅ Bot activo',
    webhook: '/webhook',
    time: new Date().toISOString(),
  });
});

// ─── Obtener Chat ID (útil para configuración) ────────────────────────────────
app.get('/get-chat-id', async (req, res) => {
  try {
    const url = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getUpdates`;
    const r = await fetch(url);
    const data = await r.json();
    const updates = data.result || [];
    if (!updates.length) {
      return res.json({ message: 'Sin mensajes aún. Envía /start a tu bot en Telegram primero.' });
    }
    const ids = [...new Set(updates.map(u => u.message?.chat?.id).filter(Boolean))];
    res.json({ chat_ids: ids, raw: updates.slice(-3) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Bot corriendo en puerto ${PORT}`));
