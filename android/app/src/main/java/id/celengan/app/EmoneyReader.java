package id.celengan.app;

import android.nfc.Tag;
import android.nfc.tech.IsoDep;
import android.nfc.tech.NfcF;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads Indonesian prepaid e-money cards over NFC: balance, card number and the history kept on the chip.
 * Read-only: nothing is ever written to the card. Command sequences follow community reverse-engineering
 * (documented in the open-source tapMoney project); cards that need a bank SAM report balance unknown.
 */
public class EmoneyReader {
    private static final TimeZone WIB = TimeZone.getTimeZone("Asia/Jakarta");

    public static JSONObject read(Tag tag) throws Exception {
        for (String t : tag.getTechList()) {
            if (t.equals(NfcF.class.getName())) return readKmt(NfcF.get(tag));
        }
        IsoDep iso = IsoDep.get(tag);
        if (iso == null) throw new Exception("Kartu ini bukan kartu e-money yang dikenali");
        iso.connect();
        iso.setTimeout(3000);
        try {
            JSONObject r;
            if ((r = mandiri(iso)) != null) return r;
            if ((r = flazz(iso)) != null) return r;
            if ((r = tapcash(iso)) != null) return r;
            if ((r = jakcard(iso)) != null) return r;
            if ((r = brizzi(iso)) != null) return r;
            throw new Exception("Jenis kartu belum didukung");
        } finally {
            try { iso.close(); } catch (Exception ignored) {}
        }
    }

    // ---------- helpers ----------
    static byte[] unhex(String s) {
        s = s.replace(" ", "");
        byte[] b = new byte[s.length() / 2];
        for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(s.substring(i * 2, i * 2 + 2), 16);
        return b;
    }
    static String hex(byte[] b, int from, int to) {
        StringBuilder sb = new StringBuilder();
        for (int i = from; i < to && i < b.length; i++) sb.append(String.format("%02X", b[i]));
        return sb.toString();
    }
    static String hex(byte[] b) { return hex(b, 0, b.length); }
    static byte[] tx(IsoDep iso, String apdu) {
        try { return iso.transceive(unhex(apdu)); } catch (Exception e) { return new byte[0]; }
    }
    static boolean ok(byte[] r) {
        if (r.length < 2) return false;
        int a = r[r.length - 2] & 0xFF, b = r[r.length - 1] & 0xFF;
        return (a == 0x90 || a == 0x91) && b == 0x00;
    }
    static byte[] data(byte[] r) {
        byte[] d = new byte[Math.max(0, r.length - 2)];
        System.arraycopy(r, 0, d, 0, d.length);
        return d;
    }
    static long be(byte[] b, int from, int len) { long v = 0; for (int i = 0; i < len; i++) v = (v << 8) | (b[from + i] & 0xFF); return v; }
    static long le(byte[] b, int from, int len) { long v = 0; for (int i = len - 1; i >= 0; i--) v = (v << 8) | (b[from + i] & 0xFF); return v; }
    static int bcd(byte x) { return ((x >> 4) & 0xF) * 10 + (x & 0xF); }
    static boolean select(IsoDep iso, String aid) { return ok(tx(iso, "00A40400" + String.format("%02X", aid.length() / 2) + aid + "00")); }

    static JSONObject result(String provider, String number, Long balance) throws Exception {
        JSONObject r = new JSONObject();
        r.put("provider", provider);
        r.put("number", number == null ? "" : number);
        if (balance != null && balance >= 0 && balance <= 20000000) r.put("balance", balance);
        r.put("history", new JSONArray());
        return r;
    }
    static void entry(JSONObject r, long timeMs, long amount, boolean topup, String terminal, Set<String> seen) throws Exception {
        if (amount <= 0 || amount > 20000000) return;
        String key = timeMs + ":" + amount + ":" + topup;
        if (!seen.add(key)) return;
        JSONObject e = new JSONObject();
        e.put("time", timeMs);
        e.put("amount", amount);
        e.put("type", topup ? "topup" : "pay");
        e.put("terminal", terminal == null ? "" : terminal.trim());
        r.getJSONArray("history").put(e);
    }
    static long wib(int y, int mo, int d, int h, int mi, int s) {
        if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return -1;
        Calendar c = Calendar.getInstance(WIB);
        c.clear();
        c.set(y, mo - 1, d, h, mi, s);
        return c.getTimeInMillis();
    }

    // ---------- Mandiri e-money ----------
    static JSONObject mandiri(IsoDep iso) throws Exception {
        if (!select(iso, "A000000018300001") && !select(iso, "0000000000000001")) return null;
        String pan = null;
        byte[] p = tx(iso, "00B300003F");
        if (ok(p)) { String h = hex(data(p), 0, 8); if (h.matches("\\d{16}")) pan = h; }
        Long bal = null;
        byte[] b = tx(iso, "00B2010400");
        if (ok(b) && data(b).length >= 16) {
            byte[] d = data(b);
            bal = be(d, 12, 4);
            if (pan == null) { String a = hex(d, 0, 8), c = hex(d, 8, 16); pan = a.startsWith("60") ? a : c.startsWith("60") ? c : null; }
        }
        if (bal == null || bal > 20000000) { byte[] f = tx(iso, "00B500000A"); if (ok(f) && data(f).length >= 4) bal = le(data(f), 0, 4); }
        JSONObject r = result("emoney", pan, bal);
        Set<String> seen = new HashSet<>();
        // log records: 6 BCD bytes date/time, type LE (100/256/336 = top-up), amount LE, balance LE, terminal
        for (String sfi : new String[] { "24", "44" }) {
            for (int rec = 1; rec <= 30; rec++) {
                byte[] x = tx(iso, "00B2" + String.format("%02X", rec) + sfi + "00");
                if (!ok(x)) break;
                byte[] d = data(x);
                if (d.length < 16) continue;
                long t = wib(2000 + bcd(d[0]), bcd(d[1]), bcd(d[2]), bcd(d[3]), bcd(d[4]), bcd(d[5]));
                if (t < 0) continue;
                int type = (int) le(d, 6, 2);
                entry(r, t, le(d, 8, 4), type == 100 || type == 256 || type == 336, d.length >= 20 ? hex(d, 16, 20) : "", seen);
            }
        }
        return r;
    }

    // ---------- BCA Flazz ----------
    static JSONObject flazz(IsoDep iso) throws Exception {
        if (select(iso, "A0000000180F0000018001")) {
            String pan = null;
            if (ok(tx(iso, "00A40100020200"))) {
                byte[] x = tx(iso, "00B081008E");
                if (ok(x)) pan = findPan(new String(data(x), StandardCharsets.ISO_8859_1));
            }
            Long bal = null;
            byte[] b = tx(iso, "803200030400000000");
            if (ok(b) && data(b).length >= 4) bal = be(data(b), 1, 3);
            else { byte[] f = tx(iso, "805C000204"); if (ok(f) && data(f).length >= 3) bal = be(data(f), 0, 3); }
            return result("flazz", pan, bal);
        }
        if (select(iso, "A00000000386980701")) {
            // first-generation Flazz keeps its balance encrypted (needs the bank's SAM)
            JSONObject r = result("flazz", null, null);
            r.put("note", "Flazz generasi lama: saldonya terenkripsi dan hanya bisa dibaca mesin bank. Cocokkan saldo manual.");
            return r;
        }
        return null;
    }
    static String findPan(String s) {
        Matcher m = Pattern.compile(";(\\d{16})=").matcher(s);
        if (m.find()) return m.group(1);
        m = Pattern.compile("(\\d{16})").matcher(s);
        return m.find() ? m.group(1) : null;
    }

    // ---------- BNI TapCash ----------
    static JSONObject tapcash(IsoDep iso) throws Exception {
        if (!select(iso, "112233445566") && !select(iso, "A000424E49100001")) return null;
        byte[] b = tx(iso, "9032030000");
        if (!ok(b)) b = tx(iso, "90320300");
        Long bal = null; String pan = null;
        if (ok(b) && b.length >= 5) {
            bal = be(b, 2, 3);
            byte[] d = data(b);
            if (d.length >= 16) { String h = hex(d, 8, 16); if (h.matches("\\d{16}")) pan = h; }
        }
        JSONObject r = result("tapcash", pan, bal);
        Set<String> seen = new HashSet<>();
        final long epoch1995 = 788893200L; // 1995-01-01 00:00 WIB in Unix seconds
        for (int i = 1; i <= 10; i++) {
            byte[] x = tx(iso, "9032010001" + String.format("%02X", i) + "00");
            if (!ok(x)) break;
            byte[] d = data(x);
            if (d.length < 16) continue;
            int type = d[0] & 0xFF;
            long raw = be(d, 1, 3);
            if ((d[1] & 0x80) != 0) raw = raw - 0x1000000;
            long secs = be(d, 4, 4);
            entry(r, (epoch1995 + secs) * 1000L, Math.abs(raw), type == 3 || type == 4 || type == 6, hex(d, 8, 14), seen);
        }
        return r;
    }

    // ---------- Bank DKI JakCard ----------
    static JSONObject jakcard(IsoDep iso) throws Exception {
        if (select(iso, "A0000000030002")) {
            String pan = null;
            byte[] p = tx(iso, "00B2010C00");
            if (ok(p)) { String h = hex(data(p)); if (h.length() >= 32 && h.substring(16, 32).matches("\\d{16}")) pan = h.substring(16, 32); }
            if (pan != null && pan.startsWith("6019")) return null; // Mega Cash, not JakCard
            Long bal = null;
            byte[] b = tx(iso, "805C000004");
            if (ok(b) && data(b).length >= 4) { try { bal = Long.parseLong(hex(data(b), 0, 4), 16); } catch (Exception ignored) {} }
            return result("jakcard", pan, bal);
        }
        if (ok(tx(iso, "00A404000E315449432E4943415348303101010000"))) {
            byte[] b = tx(iso, "904C000004");
            return result("jakcard", null, ok(b) && data(b).length >= 4 ? be(data(b), 0, 4) : null);
        }
        return null;
    }

    // ---------- BRI BRIZZI (DESFire) ----------
    static JSONObject brizzi(IsoDep iso) throws Exception {
        if (!ok(tx(iso, "905A00000301000000")) && !ok(tx(iso, "905A00000316000000"))) return null;
        String pan = null;
        for (String c : new String[] { "90BD0000070000000017000000", "90BD0000070000000020000000", "90BD0000070100000017000000" }) {
            byte[] x = tx(iso, c);
            if (ok(x)) { String h = hex(data(x)); if (h.length() >= 22) { String cand = h.substring(6, 22); if (cand.matches("\\d{16}")) { pan = cand; break; } } }
        }
        Long bal = null;
        for (String f : new String[] { "01", "00", "02", "03" }) {
            byte[] x = tx(iso, "906C000001" + f + "00");
            if (ok(x) && data(x).length >= 4) { long v = le(data(x), 0, 4); if (v >= 0 && v <= 20000000) { bal = v; break; } }
        }
        JSONObject r = result("brizzi", pan, bal);
        if (bal == null) r.put("note", "Saldo BRIZZI dikunci dengan autentikasi bank, jadi belum bisa dibaca di sini. Cocokkan saldo manual atau dari screenshot BRImo.");
        return r;
    }

    // ---------- KMT (FeliCa) ----------
    static JSONObject readKmt(NfcF f) throws Exception {
        f.connect();
        try {
            byte[] idm = f.getTag().getId();
            byte[] balBlock = felicaRead(f, idm, 0x1017, 1);
            Long bal = balBlock != null ? le(balBlock, 0, 4) : null;
            byte[] num = felicaRead(f, idm, 0x300B, 1);
            String pan = null;
            if (num != null) { String a = new String(num, StandardCharsets.US_ASCII).replaceAll("[^0-9]", ""); pan = a.length() >= 10 ? a : hex(num, 0, 8); }
            JSONObject r = result("kmt", pan, bal);
            byte[] hist = felicaRead(f, idm, 0x200F, 5);
            Set<String> seen = new HashSet<>();
            if (hist != null) {
                for (int i = 0; i + 16 <= hist.length; i += 16) {
                    long secs = be(hist, i, 4);
                    long amount = le(hist, i + 4, 4);
                    int proc = hist[i + 12] & 0xFF;
                    long t = (946684800L + secs) * 1000L; // seconds from 2000-01-01 07:00 WIB
                    if (t < 1546275600000L) t = (946663200L + secs) * 1000L; // older cards count from 01:00 WIB
                    entry(r, t, amount, proc != 1 && proc != 2, proc == 1 ? "Kereta" : proc == 2 ? "Toko" : "Isi ulang", seen);
                }
            }
            return r;
        } finally {
            try { f.close(); } catch (Exception ignored) {}
        }
    }
    // Read Without Encryption (0x06): returns the concatenated 16-byte blocks, or null
    static byte[] felicaRead(NfcF f, byte[] idm, int service, int blocks) {
        try {
            byte[] cmd = new byte[1 + 1 + 8 + 1 + 2 + 1 + blocks * 2];
            int i = 0;
            cmd[i++] = (byte) cmd.length;
            cmd[i++] = 0x06;
            System.arraycopy(idm, 0, cmd, i, 8); i += 8;
            cmd[i++] = 1;
            cmd[i++] = (byte) (service & 0xFF);
            cmd[i++] = (byte) ((service >> 8) & 0xFF);
            cmd[i++] = (byte) blocks;
            for (int b = 0; b < blocks; b++) { cmd[i++] = (byte) 0x80; cmd[i++] = (byte) b; }
            byte[] r = f.transceive(cmd);
            if (r.length < 13 || r[10] != 0 || r[11] != 0) return null;
            int n = r[12] & 0xFF;
            byte[] out = new byte[Math.min(n * 16, r.length - 13)];
            System.arraycopy(r, 13, out, 0, out.length);
            return out;
        } catch (Exception e) {
            return null;
        }
    }
}
