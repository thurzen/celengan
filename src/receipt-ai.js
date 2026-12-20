// Loaded only when a receipt is scanned, so the SDK does not slow down app start.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';

// the user chose Haiku: reading a receipt costs about Rp10 instead of ~Rp400 on Opus
export const MODEL = 'claude-haiku-5-5';

function schemaFor(state) {
  const cats = state.categories.filter((c) => c.type === 'expense').map((c) => c.id);
  const accs = state.accounts.filter((a) => !a.archived).map((a) => a.id);
  return z.object({
    is_receipt: z.boolean().describe('true if the photo is a receipt, invoice, bill or payment proof'),
    merchant: z.string().describe('store / merchant name as printed, or empty'),
    date: z.string().describe('purchase date as YYYY-MM-DD, or empty if not printed'),
    total: z.number().describe('final amount paid, after tax/discount, in the receipt currency'),
    currency: z.string().describe('ISO code such as IDR, USD, SGD'),
    items: z.array(z.object({ name: z.string(), qty: z.number(), price: z.number() })).describe('line items, at most 30'),
    category_id: z.enum(cats.length ? cats : ['lainnya']),
    payment_method: z.enum(['cash', 'debit', 'credit', 'qris', 'ewallet', 'transfer', 'unknown']),
    card_hint: z.string().describe('issuer / app / last 4 digits seen on the receipt, e.g. "BCA 4821", "GoPay", or empty'),
    account_id: z.enum([...(accs.length ? accs : ['none']), 'unknown']),
    note: z.string().describe('short note in Indonesian, e.g. "Belanja bulanan" or "Makan siang"'),
    fuel: z.object({
      liters: z.number().describe('volume in liters, e.g. 16.13'),
      price: z.number().describe('price per liter'),
      total: z.number(),
      product: z.string().describe('fuel name such as Pertalite, Pertamax, Shell V-Power'),
      station: z.string().describe('Pertamina, Shell, BP, Vivo'),
      odo: z.number().describe('odometer in km only if printed or handwritten, else 0'),
    }).nullable().describe('gas station receipts only; null for everything else'),
  });
}

function promptFor(state) {
  const cats = state.categories.filter((c) => c.type === 'expense').map((c) => `${c.id}: ${c.name}`).join('\n');
  const accs = state.accounts.filter((a) => !a.archived).map((a) => `${a.id}: ${a.name} (${a.institution || ''}, ${a.type}${a.last4 ? ', ****' + a.last4 : ''})`).join('\n');
  return `Read this receipt photo for a personal finance app (Indonesia, amounts usually in Rupiah).

Return the purchase: merchant, date, final total actually paid, currency, and the line items.
Indonesian receipts use dots as thousand separators ("Rp 25.500" = 25500) and may show "TOTAL", "GRAND TOTAL", "TOTAL BAYAR" or "TUNAI/KEMBALI"; use the amount paid, not the cash handed over or the change.

Pick the spending category from this list (id: name):
${cats}

Pick which of the user's accounts paid, from this list (id: name), using card digits, bank names (BCA, Mandiri, BNI, BRI…), e-wallets (GoPay, OVO, DANA, ShopeePay) or "TUNAI" for cash printed on the receipt. Use "unknown" when the receipt does not show it:
${accs}

How to read it accurately:
- A long receipt may come as several overlapping slices of the same paper, top to bottom. Read them as one receipt and do not count the overlapping lines twice.
- Thermal print is often faded: read each digit carefully. The final total must agree with the rest of the receipt. Check it against SUBTOTAL + tax/service − discount, against TUNAI − KEMBALI (cash minus change), and against the sum of the line items. If one reading of a digit makes these agree and another does not, use the one that agrees.
- Dates on Indonesian receipts are day first (05/12/26 = 5 December 2026). The date cannot be in the future.
- Merchant: the store or brand name at the top (e.g. Indomaret, Alfamart, Starbucks), not the company's legal name (PT ...), the address or the branch code.
- Items: product names as printed, quantity, and the line amount (quantity × unit price). Leave out tax, service, discount, rounding, donation, cash and change lines.

If the photo is not a receipt, set is_receipt to false and total to 0.`;
}

export function friendlyError(e) {
  if (e instanceof Anthropic.AuthenticationError) return 'API key salah atau sudah dicabut. Periksa di Pengaturan → AI.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'API key ini tidak punya akses. Cek akun Claude Console-mu.';
  if (e instanceof Anthropic.RateLimitError) return 'Terlalu banyak permintaan. Coba lagi sebentar lagi.';
  if (e instanceof Anthropic.BadRequestError && /credit|balance|billing/i.test(e.message)) return 'Saldo kredit Claude Console habis. Isi ulang di platform.claude.com.';
  if (e instanceof Anthropic.APIConnectionError) return 'Tidak ada koneksi internet.';
  if (e instanceof Anthropic.BadRequestError) return 'Claude menolak permintaan: ' + String(e.message || '').slice(0, 160);
  if (e instanceof Anthropic.APIError) return 'Claude sedang bermasalah (' + (e.status || '') + '). Coba lagi.';
  return e?.message || 'Gagal membaca struk';
}

export async function readReceipt(state, dataUrl, apiKey) {
  if (!apiKey) throw new Error('no-key');
  // the key lives on this phone only, so calling the API straight from the app is intended here
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  // the paper only, cut into slices when it is long, so every line keeps readable letters
  const { slicesForAi } = await import('./paper.js');
  const parts = await slicesForAi(dataUrl).catch(() => [dataUrl]);
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    // medium effort leaves room to cross-check the total against the other numbers (still about Rp15 per receipt on Haiku)
    output_config: { effort: 'medium', format: zodOutputFormat(schemaFor(state)) },
    messages: [
      {
        role: 'user',
        content: [
          ...parts.map((p) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: p.split(',')[1] } })),
          { type: 'text', text: promptFor(state) },
        ],
      },
    ],
  });
  if (response.stop_reason === 'refusal') throw new Error('Claude menolak membaca foto ini.');
  if (!response.parsed_output) throw new Error('Hasil tidak terbaca, coba foto ulang yang lebih jelas.');
  return response.parsed_output;
}


export async function checkKey(apiKey) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  await client.models.retrieve(MODEL);
}

// ---------- account statement (mutasi) screenshots ----------
export async function readStatement(state, dataUrl, apiKey) {
  if (!apiKey) throw new Error('no-key');
  const all = state.categories.map((c) => c.id);
  const accs = state.accounts.filter((a) => !a.archived).map((a) => a.id);
  const schema = z.object({
    bank_hint: z.string().describe('bank or e-wallet app shown, e.g. BCA, Mandiri, GoPay, or empty'),
    account_id: z.enum([...(accs.length ? accs : ['none']), 'unknown']),
    items: z.array(z.object({
      date: z.string().describe('YYYY-MM-DD; use the year shown, else the current year'),
      description: z.string().describe('counterparty or merchant and purpose, short, as shown'),
      amount: z.number().describe('positive amount in Rupiah'),
      type: z.enum(['expense', 'income']).describe('expense for debit / money out (DB, minus), income for credit / money in (CR, plus)'),
      category_id: z.enum(all.length ? all : ['lainnya']),
    })).describe('every transaction row visible, top to bottom; skip balance and total rows'),
  });
  const cats = state.categories.map((c) => `${c.id}: ${c.name} (${c.type})`).join('\n');
  const accList = state.accounts.filter((a) => !a.archived).map((a) => `${a.id}: ${a.name} (${a.institution || ''}${a.last4 ? ', ****' + a.last4 : ''})`).join('\n');
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: 'low', format: zodOutputFormat(schema) },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: dataUrl.split(',')[1] } },
        { type: 'text', text: `This is a screenshot of a bank account statement or e-wallet history (Indonesia). Today is ${new Date().toISOString().slice(0, 10)}.
List every transaction row. Indonesian amounts use dots for thousands ("Rp 25.500" = 25500, "150.000,00" = 150000). BCA marks money out with DB and money in with CR, and shows the running balance after the amount: never use the balance as the amount. Other apps show "-Rp" for money out and "+Rp" for money in. Date headers such as "Hari ini", "Kemarin" or "05 Des" apply to the rows under them.

Category for each row (id: name (type)), matching its type:
${cats}

Which of the user's accounts this statement belongs to (or "unknown"):
${accList}` },
      ],
    }],
  });
  if (response.stop_reason === 'refusal') throw new Error('Claude menolak membaca gambar ini.');
  if (!response.parsed_output) throw new Error('Hasil tidak terbaca, coba screenshot yang lebih jelas.');
  return response.parsed_output;
}

// ---------- e-tickets (flight, train, hotel, event, cinema) ----------
export async function readTicket(dataUrl, pdfText, apiKey) {
  if (!apiKey) throw new Error('no-key');
  const S = (d) => z.string().describe(d + '; empty if not shown');
  const schema = z.object({
    kind: z.enum(['flight', 'train', 'hotel', 'event', 'movie']),
    title: S('short label: destination city for trips, hotel name, event or film name'),
    carrier: S('airline, train operator, or ticket platform for events'),
    number: S('flight number like "GA 404" or train name'),
    from: S('origin airport IATA code or station code'), to: S('destination IATA or station code'),
    fromCity: S('origin city or station name'), toCity: S('destination city or station name'),
    date: S('departure / check-in / event date YYYY-MM-DD'), boarding: S('boarding, departure, check-in or show time HH:MM'),
    until: S('hotel check-out date YYYY-MM-DD'), nights: S('number of nights'),
    venue: S('hotel, venue or cinema name'), address: S('hotel or venue address'), room: S('room type'), guests: S('number of guests'),
    seat: S('seat'), gate: S('gate or door'), coach: S('train coach'), section: S('event category / section'), studio: S('cinema studio'),
    klass: S('cabin or travel class'), ref: S('booking code / PNR / order id'), holder: S('passenger or guest name'),
  });
  const content = [];
  if (dataUrl) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: dataUrl.split(',')[1] } });
  content.push({ type: 'text', text: `This is an e-ticket or booking voucher (Indonesia: Traveloka, Tiket.com, Agoda, KAI Access, airline apps). Today is ${new Date().toISOString().slice(0, 10)}. Extract the details for a travel wallet.${pdfText ? '\n\nText from the PDF:\n' + pdfText.slice(0, 6000) : ''}` });
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const response = await client.messages.parse({ model: MODEL, max_tokens: 16000, output_config: { effort: 'low', format: zodOutputFormat(schema) }, messages: [{ role: 'user', content }] });
  if (response.stop_reason === 'refusal') throw new Error('Claude menolak membaca tiket ini.');
  if (!response.parsed_output) throw new Error('Tiket tidak terbaca.');
  return response.parsed_output;
}
