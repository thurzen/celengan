package id.celengan.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

/** Home screen widget: net worth, spending this cycle, safe-to-spend, next bill, waiting bank alerts. */
public class Widget extends AppWidgetProvider {
    static final String PREFS = "celengan_widget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    public static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, Widget.class));
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    /** called when a new bank alert is queued, to update the "waiting" counter */
    public static void badge(Context ctx) {
        try { refresh(ctx); } catch (Exception ignored) {}
    }

    private static PendingIntent open(Context ctx, String action, int code) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (action != null) i.putExtra("celengan_action", action);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_summary);
        JSONObject d;
        try {
            d = new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("data", "{}"));
        } catch (Exception e) {
            d = new JSONObject();
        }
        boolean hide = d.optBoolean("hide", false);
        String dots = "Rp•••••";
        v.setTextViewText(R.id.w_profile, d.optString("profile", "Celengan"));
        v.setTextViewText(R.id.w_label, d.optString("label", "Kekayaan bersih"));
        v.setTextViewText(R.id.w_net, hide ? dots : d.optString("net", "Buka Celengan"));
        v.setTextViewText(R.id.w_spent_label, d.optString("spentLabel", "Terpakai"));
        v.setTextViewText(R.id.w_spent, hide ? dots : d.optString("spent", "-"));
        v.setTextViewText(R.id.w_safe_label, d.optString("safeLabel", "Aman / hari"));
        v.setTextViewText(R.id.w_safe, hide ? dots : d.optString("safe", "-"));
        String due = d.optString("due", "");
        v.setTextViewText(R.id.w_due, due);
        v.setViewVisibility(R.id.w_due, due.isEmpty() ? View.GONE : View.VISIBLE);
        int waiting = Captures.all(ctx).length();
        v.setTextViewText(R.id.w_wait, waiting + " " + d.optString("waitLabel", "menunggu"));
        v.setViewVisibility(R.id.w_wait, waiting > 0 ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.w_root, open(ctx, null, 1));
        v.setOnClickPendingIntent(R.id.w_add, open(ctx, "add", 2));
        v.setOnClickPendingIntent(R.id.w_wait, open(ctx, "inbox", 3));
        return v;
    }
}
