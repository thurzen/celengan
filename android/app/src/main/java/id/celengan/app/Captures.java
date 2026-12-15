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

    // one-time codes must never be stored, and offers are not transactions
    // (a real alert may end with "jangan berikan OTP", so an actual 4-8 digit code has to be next to the word)
    private static final String CODE_WORD = "(otp|kode (verifikasi|rahasia|keamanan|otorisasi)|verification code|security code|one.?time (code|password))";
    private static final Pattern SECRET = Pattern.compile("(?i)\\b" + CODE_WORD + "\\b[^\\d.\\n]{0,25}\\b\\d{4,8}\\b|\\b\\d{4,8}\\b[^\\d.\\n]{0,15}\\b" + CODE_WORD + "\\b");
    private static final Pattern OFFER = Pattern.compile("(?i)\\b(promo|voucher|s/d|hingga rp|up to|diskon|klaim)\\b");
    private static final Pattern DONE = Pattern.compile("(?i)(berhasil|sukses|telah|diterima|received|successful|debit|kredit)");

    private Captures() {}

    public static boolean looksLikeTransaction(String text) {
        if (text == null || SECRET.matcher(text).find()) return false;
        if (OFFER.matcher(text).find() && !DONE.matcher(text).find()) return false;
        return MONEY.matcher(text).find() && TXN.matcher(text).find();
    }

    /** returns false when the message was already queued */
    public static synchronized boolean add(Context ctx, String source, String app, String title, String text) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray q = new JSONArray(p.getString(KEY, "[]"));
            String body = (title == null ? "" : title + " ") + (text == null ? "" : text);
            // skip exact duplicates seen in the last few entries (notifications are often re-posted)
            for (int i = Math.max(0, q.length() - 20); i < q.length(); i++) {
                if (body.trim().equals(q.getJSONObject(i).optString("text"))) return false;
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
            return true;
        } catch (Exception e) {
            return false;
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
            if (out.length() == 0) androidx.core.app.NotificationManagerCompat.from(ctx).cancel(ALERT_ID);
        } catch (Exception ignored) {
        }
    }

    // ---------- "which category?" notification ----------
    static final String ALERT_CHANNEL = "celengan_captures";
    static final int ALERT_ID = 4100;

    static void setAlert(Context ctx, boolean on) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("alert", on).apply();
    }

    /** One notification for everything that waits; tapping it opens the review page. */
    static void alert(Context ctx, String app, String text) {
        if (!ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("alert", true)) return;
        try {
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                android.app.NotificationChannel ch = new android.app.NotificationChannel(ALERT_CHANNEL, "Transaksi baru dari bank", android.app.NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Mengingatkan untuk memilih kategori transaksi yang baru masuk");
                ctx.getSystemService(android.app.NotificationManager.class).createNotificationChannel(ch);
            }
            java.util.regex.Matcher m = Pattern.compile("(?i)(?:rp\\.?|idr)\\s?(\\d[\\d.,]*\\d|\\d)").matcher(text == null ? "" : text);
            int waiting = all(ctx).length();
            String title = (m.find() ? "Rp" + m.group(1) : "Transaksi baru") + (app == null || app.isEmpty() ? "" : " · " + app);
            String body = "Masuk kategori apa? Ketuk untuk memilih." + (waiting > 1 ? " " + waiting + " transaksi menunggu." : "");
            android.content.Intent open = new android.content.Intent(ctx, MainActivity.class)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("celengan_action", "inbox");
            android.app.PendingIntent tap = android.app.PendingIntent.getActivity(ctx, ALERT_ID, open, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
            androidx.core.app.NotificationManagerCompat.from(ctx).notify(ALERT_ID, new androidx.core.app.NotificationCompat.Builder(ctx, ALERT_CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher).setContentTitle(title).setContentText(body)
                .setPriority(androidx.core.app.NotificationCompat.PRIORITY_HIGH)
                .setVisibility(androidx.core.app.NotificationCompat.VISIBILITY_PRIVATE)
                .setAutoCancel(true).setContentIntent(tap).build());
        } catch (SecurityException ignored) {
        }
    }
}
