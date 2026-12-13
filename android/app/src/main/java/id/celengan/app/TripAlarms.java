package id.celengan.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Ticket countdown notifications at the exact minute, even with Celengan closed.
 * The web side hands over the milestone list; it is kept so alarms come back after a reboot.
 */
public class TripAlarms extends BroadcastReceiver {
    static final String PREFS = "celengan_alarms";
    static final String CHANNEL = "celengan_trips";

    static void channel(Context ctx) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Hitung mundur tiket", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Check-in, berangkat ke bandara / stasiun, boarding, hotel");
            ch.enableVibration(true);
            ctx.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
    }

    static PendingIntent pending(Context ctx, int code, JSONObject m) {
        Intent i = new Intent(ctx, TripAlarms.class).setAction("id.celengan.app.TRIP_ALARM");
        if (m != null) {
            i.putExtra("title", m.optString("title"));
            i.putExtra("body", m.optString("body"));
            i.putExtra("pass", m.optString("pass"));
            i.putExtra("key", m.optString("key"));
        }
        return PendingIntent.getBroadcast(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** replace every scheduled alarm with this list */
    static void schedule(Context ctx, JSONArray list) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        int old = p.getInt("count", 0);
        for (int i = 0; i < old; i++) am.cancel(pending(ctx, 7000 + i, null));
        long now = System.currentTimeMillis();
        int n = 0;
        JSONArray kept = new JSONArray();
        for (int i = 0; i < list.length() && n < 60; i++) {
            JSONObject m = list.optJSONObject(i);
            if (m == null || m.optLong("at") <= now) continue;
            PendingIntent pi = pending(ctx, 7000 + n, m);
            long at = m.optLong("at");
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            else if (Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            else am.setExact(AlarmManager.RTC_WAKEUP, at, pi);
            kept.put(m);
            n++;
        }
        p.edit().putInt("count", n).putString("list", kept.toString()).apply();
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || "android.intent.action.MY_PACKAGE_REPLACED".equals(a)) {
            try { schedule(ctx, new JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("list", "[]"))); } catch (Exception ignored) {}
            return;
        }
        channel(ctx);
        Intent open = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra("celengan_action", "pass:" + intent.getStringExtra("pass"));
        PendingIntent tap = PendingIntent.getActivity(ctx, intent.getStringExtra("key") == null ? 0 : intent.getStringExtra("key").hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String body = intent.getStringExtra("body");
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(intent.getStringExtra("title"))
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(tap);
        try { NotificationManagerCompat.from(ctx).notify(intent.getStringExtra("key") == null ? 1 : intent.getStringExtra("key").hashCode(), b.build()); } catch (SecurityException ignored) {}
    }
}
