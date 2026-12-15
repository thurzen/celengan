package id.celengan.app;

import android.app.Notification;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * Reads notifications from bank / e-wallet apps (only after the user grants "Notification access").
 * Anything that looks like a transaction is queued on the phone for Celengan to read; nothing leaves the device.
 */
public class BankNotificationListener extends NotificationListenerService {
    // chat and social apps: their messages may mention "Rp" but are not bank alerts
    private static final Set<String> IGNORE = new HashSet<>(Arrays.asList(
            "id.celengan.app", "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "com.instagram.android",
            "com.facebook.orca", "com.facebook.katana", "com.twitter.android", "com.zhiliaoapp.musically",
            "com.ss.android.ugc.trill", "com.discord", "jp.naver.line.android", "com.google.android.apps.messaging"));

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            String pkg = sbn.getPackageName();
            if (IGNORE.contains(pkg)) return;
            Notification n = sbn.getNotification();
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle e = n.extras;
            CharSequence title = e.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence big = e.getCharSequence(Notification.EXTRA_BIG_TEXT);
            CharSequence text = big != null ? big : e.getCharSequence(Notification.EXTRA_TEXT);
            String body = (title == null ? "" : title + " ") + (text == null ? "" : text);
            if (!Captures.looksLikeTransaction(body)) return;
            String app = appLabel(pkg);
            if (!Captures.add(this, "notif", app, title == null ? null : title.toString(), text == null ? null : text.toString())) return;
            Captures.alert(this, app, body);
            Widget.badge(this);
        } catch (Exception ignored) {
        }
    }

    private String appLabel(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            return pm.getApplicationLabel(ai).toString();
        } catch (Exception e) {
            return pkg;
        }
    }
}
