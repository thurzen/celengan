// Little brand tiles for bills. Marks come from Simple Icons (CC0); names it does not carry get a plain
// lettermark in the brand's colour. Anything unknown keeps the emoji the user picked.
import {
  siNetflix, siSpotify, siYoutube, siYoutubemusic, siGoogle, siGoogledrive, siIcloud, siApple, siApplemusic, siHbo, siClaude, siAnthropic, siGooglegemini, siPerplexity, siCursor,
  siNotion, siGithub, siFigma, siZoom, siDropbox, siPlaystation, siSteam, siDiscord, siTwitch, siCrunchyroll, siDuolingo, siGrab, siGojek, siShopee, siCloudflare, siVercel, siNordvpn,
  siTelegram, siStrava, siHostinger, siNamecheap, siGodaddy, siRoblox, siX, siWhatsapp, siTinder,
} from 'simple-icons';

const I = (re, icon, bg, fg = '#fff') => ({ re, path: icon.path, bg: bg || '#' + icon.hex, fg });
const L = (re, text, bg, fg = '#fff') => ({ re, text, bg, fg });

// first match wins, so the specific names come first
const BRANDS = [
  I(/youtube music/i, siYoutubemusic), I(/youtube/i, siYoutube), I(/netflix/i, siNetflix, '#141414', '#e50914'), I(/spotify/i, siSpotify, '#121212', '#1ed760'),
  I(/apple music/i, siApplemusic), I(/icloud/i, siIcloud), I(/\bapple\b/i, siApple, '#16171a'), I(/google (drive|one)/i, siGoogledrive, '#ffffff', '#4285f4'), I(/gemini/i, siGooglegemini), I(/google/i, siGoogle, '#ffffff', '#4285f4'),
  I(/claude/i, siClaude), I(/anthropic/i, siAnthropic), L(/chat ?gpt|openai/i, 'GPT', '#10826a'), I(/perplexity/i, siPerplexity, '#1a7f8a'), I(/cursor/i, siCursor, '#16171a'), L(/midjourney/i, 'MJ', '#16171a'),
  L(/disney|hotstar/i, 'D+', '#1a2fb8'), I(/\bhbo\b|\bmax\b/i, siHbo, '#16171a'), L(/prime video|amazon prime/i, 'prime', '#0f79af'), L(/vidio/i, 'V', '#d71f3b'), L(/\bviu\b/i, 'viu', '#f5b800', '#1c1500'), I(/crunchyroll/i, siCrunchyroll), I(/twitch/i, siTwitch),
  L(/canva/i, 'C', '#7a3ee0'), I(/notion/i, siNotion, '#ffffff', '#111111'), I(/github/i, siGithub), I(/figma/i, siFigma, '#1e1e1e', '#f24e1e'), I(/\bzoom\b/i, siZoom), I(/dropbox/i, siDropbox), L(/microsoft|office 365|onedrive/i, 'M', '#2767b5'), L(/adobe|photoshop/i, 'A', '#d1170b'),
  I(/playstation|ps ?plus|psn/i, siPlaystation), L(/xbox|game ?pass/i, 'X', '#107c10'), L(/nintendo/i, 'N', '#d60012'), I(/\bsteam\b/i, siSteam, '#17253a'), I(/roblox/i, siRoblox, '#16171a'), I(/discord/i, siDiscord),
  I(/duolingo/i, siDuolingo, '#3f9401'), I(/grab/i, siGrab, '#008a3e'), I(/gojek|gopay/i, siGojek, '#00870f'), I(/shopee|spay/i, siShopee, '#d93d1c'), L(/tokopedia/i, 'tp', '#03850f'),
  I(/cloudflare/i, siCloudflare, '#ffffff', '#f38020'), I(/vercel/i, siVercel, '#16171a'), I(/nordvpn/i, siNordvpn), I(/hostinger/i, siHostinger), I(/namecheap/i, siNamecheap), I(/godaddy/i, siGodaddy, '#111111', '#1bdbdb'), L(/niagahoster/i, 'n', '#1c5fd4'),
  I(/telegram/i, siTelegram, '#1b86bd'), I(/strava/i, siStrava), I(/whatsapp/i, siWhatsapp, '#128c4b'), I(/tinder/i, siTinder, '#e0455a'), I(/^x premium|twitter/i, siX, '#16171a'),
  // Indonesia: lettermarks
  L(/telkomsel|simpati|\bhalo\b|kartu as/i, 'T', '#d8121f'), L(/by\.?u\b/i, 'byU', '#1f7ae0'), L(/indosat|\bim3\b/i, 'im3', '#ffd200', '#2a1f00'), L(/\bxl\b|xl prio/i, 'XL', '#1d3f9e'), L(/\baxis\b/i, 'axis', '#6d2a8d'), L(/\btri\b|\b3 (indonesia|kuota)\b/i, '3', '#16171a'), L(/smartfren/i, 'sf', '#d2174b'),
  L(/indihome/i, 'iH', '#d8232a'), L(/biznet/i, 'b', '#f07d1a', '#241000'), L(/my ?republic/i, 'my', '#6b2aa0'), L(/first ?media/i, 'FM', '#1466b0'), L(/iconnet/i, 'icon', '#0d8f9a'), L(/cbn/i, 'CBN', '#0a5da8'),
  L(/\bpln\b|listrik|token/i, '⚡', '#0b6fa8'), L(/pdam|palyja|aetra/i, '💧', '#1c7fc2'), L(/\bpgn\b|gas negara/i, 'PGN', '#1d5fa6'), L(/bpjs/i, 'BPJS', '#0b8a4d'), L(/\baxa\b/i, 'AXA', '#00008f'), L(/prudential/i, 'Pru', '#d0122a'), L(/allianz/i, 'A', '#003781'), L(/manulife/i, 'M', '#007a41'), L(/pajak|\bpbb\b/i, 'PBB', '#8a6411'),
  L(/adira/i, 'A', '#d99a00', '#241a00'), L(/\bfif\b/i, 'FIF', '#1557a5'), L(/\bbaf\b/i, 'BAF', '#0c5aa6'), L(/kredivo/i, 'K', '#e0761a', '#241000'), L(/akulaku/i, 'AL', '#d9232e'), L(/home credit/i, 'HC', '#d3122a'),
];

export const brandOf = (name) => BRANDS.find((b) => b.re.test(name || '')) || null;

// A bill's icon: its brand, unless the user chose an emoji by hand
export function BillIcon({ b, size = 40, className = '' }) {
  const brand = b.iconOwn ? null : brandOf(b.name);
  const style = { width: size, height: size, borderRadius: size * 0.3 };
  if (!brand) return <span className={'bicon ' + className} style={{ ...style, background: 'rgba(255,255,255,.95)', fontSize: size * 0.54 }} aria-hidden="true">{b.icon || '🧾'}</span>;
  const n = brand.text?.length || 0;
  return (
    <span className={'bicon ' + className} style={{ ...style, background: brand.bg, color: brand.fg }} aria-hidden="true">
      {brand.path ? <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58}><path d={brand.path} fill="currentColor" /></svg>
        : <b style={{ fontSize: size * (n > 3 ? 0.27 : n === 3 ? 0.33 : n === 2 ? 0.43 : 0.54) }}>{brand.text}</b>}
    </span>
  );
}
