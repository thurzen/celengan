package id.celengan.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.regex.Pattern;

/** Queue of bank messages caught by the notification listener / SMS receiver, read later by the app. */
public final class Captures {
    private static final String PREFS = "celengan_captures";
    private static final String KEY = "queue";
    private static final int MAX = 300;

    // a money amount plus a word that sounds like a transaction
    private static final Pattern MONEY = Pattern.compile("(?i)(rp\\.?|idr)\\s?\\d");
    private static final Pattern TXN = Pattern.compile("(?i)(transaksi|pembayaran|bayar|transfer|trf|debit|kredit|top ?up|topup|berhasil|sukses|diterima|terima|masuk|keluar|tarik|belanja|pembelian|purchase|payment|received|sent|qris|tagihan|saldo)");

    private Captures() {}

    public static boolean looksLikeTransaction(String text) {
        return text != null && MONEY.matcher(text).find() && TXN.matcher(text).find();
    }

    public static synchronized void add(Context ctx, String source, String app, String title, String text) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray q = new JSONArray(p.getString(KEY, "[]"));
            String body = (title == null ? "" : title + " ") + (text == null ? "" : text);
            // skip exact duplicates seen in the last few entries (notifications are often re-posted)
            for (int i = Math.max(0, q.length() - 20); i < q.length(); i++) {
                if (body.equals(q.getJSONObject(i).optString("text"))) return;
            }
            JSONObject o = new JSONObject();
            o.put("id", Long.toString(System.currentTimeMillis(), 36) + Integer.toString((int) (Math.random() * 1296), 36));
            o.put("source", source);
            o.put("app", app == null ? "" : app);
            o.put("text", body.trim());
            o.put("time", System.currentTimeMillis());
            q.put(o);
            while (q.length() > MAX) q.remove(0);
            p.edit().putString(KEY, q.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public static synchronized JSONArray all(Context ctx) {
        try {
            return new JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    public static synchronized void remove(Context ctx, java.util.Set<String> ids) {
        try {
            JSONArray q = all(ctx), out = new JSONArray();
            for (int i = 0; i < q.length(); i++) {
                JSONObject o = q.getJSONObject(i);
                if (!ids.contains(o.optString("id"))) out.put(o);
            }
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }
}
