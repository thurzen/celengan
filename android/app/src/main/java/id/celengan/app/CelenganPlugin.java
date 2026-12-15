package id.celengan.app;

import android.Manifest;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.nfc.NfcAdapter;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.provider.Telephony;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.HashSet;
import java.util.Set;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(
    name = "CelenganNative",
    permissions = {
        @Permission(alias = "sms", strings = { Manifest.permission.READ_SMS, Manifest.permission.RECEIVE_SMS }),
        @Permission(alias = "notify", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class CelenganPlugin extends Plugin {
    static String pendingAction = null;
    static final java.util.List<Uri> sharedUris = new java.util.ArrayList<>();
    private PluginCall nfcCall = null;
    private static final String BIO_KEY = "celengan_bio";
    private static final String BIO_PREFS = "celengan_bio";

    // ---------- open action from widget / shortcut ----------
    @PluginMethod
    public void takeAction(PluginCall call) {
        JSObject r = new JSObject();
        r.put("action", pendingAction);
        pendingAction = null;
        call.resolve(r);
    }

    void fireAction(String action) {
        JSObject d = new JSObject();
        d.put("action", action);
        notifyListeners("action", d);
    }

    // ---------- voice: the phone's own speech dialog, so Celengan needs no microphone permission ----------
    @PluginMethod
    public void listen(PluginCall call) {
        Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, "id-ID")
            .putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, "Contoh: kopi 25 ribu pakai GoPay");
        try { startActivityForResult(call, i, "onSpeech"); }
        catch (android.content.ActivityNotFoundException e) { call.reject("HP ini belum punya pengenal suara", "unavailable"); }
    }

    @ActivityCallback
    private void onSpeech(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        java.util.ArrayList<String> m = result.getData() == null ? null : result.getData().getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
        r.put("text", m == null || m.isEmpty() ? "" : m.get(0));
        call.resolve(r);
    }

    // ---------- bank notifications ----------
    @PluginMethod
    public void notificationAccess(PluginCall call) {
        Context ctx = getContext();
        String flat = Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners");
        ComponentName me = new ComponentName(ctx, BankNotificationListener.class);
        JSObject r = new JSObject();
        r.put("granted", flat != null && flat.contains(me.flattenToString()));
        call.resolve(r);
    }

    @PluginMethod
    public void openNotificationAccess(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void setCaptureAlert(PluginCall call) {
        Captures.setAlert(getContext(), Boolean.TRUE.equals(call.getBoolean("on", true)));
        call.resolve();
    }

    @PluginMethod
    public void getCaptures(PluginCall call) {
        try {
            JSObject r = new JSObject();
            r.put("items", new JSArray(Captures.all(getContext()).toString()));
            call.resolve(r);
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void removeCaptures(PluginCall call) {
        try {
            JSArray ids = call.getArray("ids");
            Set<String> set = new HashSet<>();
            for (int i = 0; i < ids.length(); i++) set.add(ids.getString(i));
            Captures.remove(getContext(), set);
            Widget.refresh(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    // ---------- SMS ----------
    @PluginMethod
    public void smsPermission(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", getPermissionState("sms") == PermissionState.GRANTED);
        call.resolve(r);
    }

    @PluginMethod
    public void requestSms(PluginCall call) {
        if (getPermissionState("sms") == PermissionState.GRANTED) {
            JSObject r = new JSObject();
            r.put("granted", true);
            call.resolve(r);
        } else requestPermissionForAlias("sms", call, "smsDone");
    }

    @PermissionCallback
    private void smsDone(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", getPermissionState("sms") == PermissionState.GRANTED);
        call.resolve(r);
    }

    /** queue bank-looking SMS from the inbox of the last N days */
    @PluginMethod
    public void scanSmsInbox(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) { call.reject("no-permission"); return; }
        int days = call.getInt("days", 30);
        long since = System.currentTimeMillis() - days * 86400000L;
        int found = 0;
        try (Cursor c = getContext().getContentResolver().query(Telephony.Sms.Inbox.CONTENT_URI,
                new String[] { Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE },
                Telephony.Sms.DATE + " > ?", new String[] { Long.toString(since) }, Telephony.Sms.DATE + " ASC")) {
            if (c != null) {
                while (c.moveToNext()) {
                    String body = c.getString(1);
                    if (Captures.looksLikeTransaction(body)) {
                        Captures.add(getContext(), "sms", c.getString(0), null, body);
                        found++;
                    }
                }
            }
        } catch (Exception e) {
            call.reject(e.getMessage());
            return;
        }
        JSObject r = new JSObject();
        r.put("found", found);
        call.resolve(r);
    }

    // ---------- widget ----------
    @PluginMethod
    public void updateWidget(PluginCall call) {
        JSObject data = call.getObject("data", new JSObject());
        getContext().getSharedPreferences(Widget.PREFS, Context.MODE_PRIVATE).edit().putString("data", data.toString()).apply();
        Widget.refresh(getContext());
        call.resolve();
    }

    // file bytes from JS: either text ("content") or binary as base64 ("base64")
    private static byte[] bytesOf(PluginCall call) {
        String b64 = call.getString("base64");
        if (b64 != null) return Base64.decode(b64, Base64.DEFAULT);
        return call.getString("content", "").getBytes(StandardCharsets.UTF_8);
    }

    /** save into the phone's Download folder (visible in Files / Unduhan) */
    @PluginMethod
    public void saveDownload(PluginCall call) {
        String name = call.getString("name", "celengan.json");
        String mime = call.getString("mime", "application/octet-stream");
        byte[] data = bytesOf(call);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, name);
                v.put(android.provider.MediaStore.Downloads.MIME_TYPE, mime);
                v.put(android.provider.MediaStore.Downloads.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS + "/Celengan");
                Uri uri = getContext().getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new Exception("Tidak bisa membuat file");
                try (java.io.OutputStream out = getContext().getContentResolver().openOutputStream(uri)) { out.write(data); }
                JSObject r = new JSObject();
                r.put("path", "Download/Celengan/" + name);
                call.resolve(r);
            } else {
                // older Android: no shared Downloads without storage permission, hand it to the share sheet instead
                shareBytes(name, data, mime);
                JSObject r = new JSObject();
                r.put("shared", true);
                call.resolve(r);
            }
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    private void shareBytes(String name, byte[] data, String mime) throws Exception {
        File dir = new File(getContext().getCacheDir(), "share");
        dir.mkdirs();
        File f = new File(dir, name);
        try (FileOutputStream out = new FileOutputStream(f)) { out.write(data); }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(mime);
        send.putExtra(Intent.EXTRA_STREAM, uri);
        send.putExtra(Intent.EXTRA_SUBJECT, name);
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(send, name);
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(chooser);
    }

    // ---------- share a file (backup, CSV, Excel) ----------
    @PluginMethod
    public void shareFile(PluginCall call) {
        try {
            String name = call.getString("name", "celengan.json");
            String mime = call.getString("mime", "application/json");
            File dir = new File(getContext().getCacheDir(), "share");
            dir.mkdirs();
            File f = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(bytesOf(call)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.putExtra(Intent.EXTRA_SUBJECT, name);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, name);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    // ---------- fingerprint / face ----------
    @PluginMethod
    public void bioStatus(PluginCall call) {
        int s = BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK);
        JSObject r = new JSObject();
        r.put("available", s == BiometricManager.BIOMETRIC_SUCCESS);
        r.put("code", s);
        r.put("enrolled", getContext().getSharedPreferences(BIO_PREFS, Context.MODE_PRIVATE).contains("pin"));
        call.resolve(r);
    }

    private SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(BIO_KEY)) {
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            g.init(new KeyGenParameterSpec.Builder(BIO_KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build());
            g.generateKey();
        }
        return (SecretKey) ks.getKey(BIO_KEY, null);
    }

    private interface OnOk { void run(); }

    private void prompt(PluginCall call, String title, OnOk ok) {
        FragmentActivity act = getActivity();
        act.runOnUiThread(() -> {
            BiometricPrompt bp = new BiometricPrompt(act, ContextCompat.getMainExecutor(act), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) { ok.run(); }
                @Override public void onAuthenticationError(int code, CharSequence msg) { call.reject(msg.toString(), Integer.toString(code)); }
            });
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle("Celengan")
                .setNegativeButtonText("Pakai PIN")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK)
                .build();
            bp.authenticate(info);
        });
    }

    /** confirm with fingerprint/face, then keep the PIN encrypted by the Android Keystore */
    @PluginMethod
    public void bioEnroll(PluginCall call) {
        String pin = call.getString("pin");
        prompt(call, "Aktifkan sidik jari / wajah", () -> {
            try {
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, key());
                byte[] ct = c.doFinal(pin.getBytes(StandardCharsets.UTF_8));
                getContext().getSharedPreferences(BIO_PREFS, Context.MODE_PRIVATE).edit()
                    .putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
                    .putString("pin", Base64.encodeToString(ct, Base64.NO_WRAP)).apply();
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void bioUnlock(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(BIO_PREFS, Context.MODE_PRIVATE);
        if (!p.contains("pin")) { call.reject("not-enrolled"); return; }
        prompt(call, "Buka Celengan", () -> {
            try {
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(p.getString("iv", ""), Base64.NO_WRAP)));
                String pin = new String(c.doFinal(Base64.decode(p.getString("pin", ""), Base64.NO_WRAP)), StandardCharsets.UTF_8);
                JSObject r = new JSObject();
                r.put("pin", pin);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    // ---------- app version (for the update check) ----------
    @PluginMethod
    public void appVersion(PluginCall call) {
        JSObject r = new JSObject();
        try {
            android.content.pm.PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            r.put("name", pi.versionName);
            r.put("code", Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
        } catch (Exception e) { r.put("name", ""); }
        call.resolve(r);
    }

    // ---------- NFC: read an e-money card ----------
    @PluginMethod
    public void nfcStatus(PluginCall call) {
        NfcAdapter a = NfcAdapter.getDefaultAdapter(getContext());
        JSObject r = new JSObject();
        r.put("available", a != null);
        r.put("enabled", a != null && a.isEnabled());
        call.resolve(r);
    }

    @PluginMethod
    public void openNfcSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_NFC_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** waits for one card tap, reads it, resolves with balance / number / history */
    @PluginMethod(returnType = PluginMethod.RETURN_PROMISE)
    public void readEmoney(PluginCall call) {
        NfcAdapter a = NfcAdapter.getDefaultAdapter(getContext());
        if (a == null) { call.reject("HP ini tidak punya NFC", "no-nfc"); return; }
        if (!a.isEnabled()) { call.reject("NFC belum aktif", "nfc-off"); return; }
        if (nfcCall != null) nfcCall.reject("Dibatalkan", "cancel");
        call.setKeepAlive(true);
        nfcCall = call;
        android.app.Activity act = getActivity();
        Bundle opts = new Bundle();
        opts.putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 250);
        act.runOnUiThread(() -> a.enableReaderMode(act, tag -> {
            PluginCall c = nfcCall;
            nfcCall = null;
            if (c == null) return;
            try {
                JSONObject res = EmoneyReader.read(tag);
                c.resolve(new JSObject(res.toString()));
            } catch (Exception e) {
                c.reject(e.getMessage() == null ? "Kartu tidak terbaca, tempel lebih lama" : e.getMessage(), "read");
            } finally {
                c.setKeepAlive(false);
                act.runOnUiThread(() -> { try { a.disableReaderMode(act); } catch (Exception ignored) {} });
            }
        }, NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_NFC_B | NfcAdapter.FLAG_READER_NFC_F | NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK | NfcAdapter.FLAG_READER_NO_PLATFORM_SOUNDS, opts));
    }

    @PluginMethod
    public void stopEmoney(PluginCall call) {
        NfcAdapter a = NfcAdapter.getDefaultAdapter(getContext());
        if (nfcCall != null) { nfcCall.reject("Dibatalkan", "cancel"); nfcCall.setKeepAlive(false); nfcCall = null; }
        android.app.Activity act = getActivity();
        if (a != null) act.runOnUiThread(() -> { try { a.disableReaderMode(act); } catch (Exception ignored) {} });
        call.resolve();
    }

    // ---------- ticket alarms ----------
    @PluginMethod
    public void scheduleAlerts(PluginCall call) {
        try {
            JSArray list = call.getArray("list", new JSArray());
            TripAlarms.schedule(getContext(), new JSONArray(list.toString()));
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void notifyPermission(PluginCall call) {
        JSObject r = new JSObject();
        boolean granted = Build.VERSION.SDK_INT < 33 || getPermissionState("notify") == PermissionState.GRANTED;
        r.put("granted", granted);
        android.app.AlarmManager am = (android.app.AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        r.put("exact", Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms());
        call.resolve(r);
    }

    @PluginMethod
    public void requestNotify(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notify") == PermissionState.GRANTED) { notifyDone(call); return; }
        requestPermissionForAlias("notify", call, "notifyDone");
    }

    @PermissionCallback
    private void notifyDone(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", Build.VERSION.SDK_INT < 33 || getPermissionState("notify") == PermissionState.GRANTED);
        call.resolve(r);
    }

    /** a notification right now (bill reminders) */
    @PluginMethod
    public void notifyNow(PluginCall call) {
        TripAlarms.channel(getContext());
        Intent open = new Intent(getContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        android.app.PendingIntent tap = android.app.PendingIntent.getActivity(getContext(), 1, open, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
        String body = call.getString("body", "");
        androidx.core.app.NotificationCompat.Builder b = new androidx.core.app.NotificationCompat.Builder(getContext(), TripAlarms.CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher).setContentTitle(call.getString("title", "Celengan")).setContentText(body)
            .setStyle(new androidx.core.app.NotificationCompat.BigTextStyle().bigText(body)).setAutoCancel(true).setContentIntent(tap);
        try { androidx.core.app.NotificationManagerCompat.from(getContext()).notify(call.getString("title", "").hashCode(), b.build()); } catch (SecurityException ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31) {
            Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }
        call.resolve();
    }

    // ---------- images / PDFs shared from other apps ----------
    @PluginMethod
    public void takeSharedFiles(PluginCall call) {
        JSArray out = new JSArray();
        synchronized (sharedUris) {
            for (Uri u : sharedUris) {
                try (java.io.InputStream in = getContext().getContentResolver().openInputStream(u)) {
                    java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
                    byte[] chunk = new byte[16384]; int n; long total = 0;
                    while ((n = in.read(chunk)) > 0) { buf.write(chunk, 0, n); total += n; if (total > 15_000_000) break; }
                    JSObject f = new JSObject();
                    f.put("type", getContext().getContentResolver().getType(u));
                    f.put("name", u.getLastPathSegment());
                    f.put("data", Base64.encodeToString(buf.toByteArray(), Base64.NO_WRAP));
                    out.put(f);
                } catch (Exception ignored) {}
            }
            sharedUris.clear();
        }
        JSObject r = new JSObject();
        r.put("files", out);
        call.resolve(r);
    }

    // ---------- self-update: download the new APK from GitHub and open the installer ----------
    @PluginMethod
    public void installApk(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://github.com/") && !url.startsWith("https://objects.githubusercontent.com/")) { call.reject("Alamat unduhan tidak valid"); return; }
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            call.reject("Izinkan Celengan memasang aplikasi, lalu tekan Cek update lagi", "need-permission");
            return;
        }
        File dir = new File(ctx.getExternalFilesDir(null), "updates");
        dir.mkdirs();
        File apk = new File(dir, "Celengan-update.apk");
        if (apk.exists()) apk.delete();
        android.app.DownloadManager dm = (android.app.DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE);
        android.app.DownloadManager.Request req = new android.app.DownloadManager.Request(Uri.parse(url))
            .setTitle("Celengan " + call.getString("version", ""))
            .setDescription("Mengunduh versi baru")
            .setMimeType("application/vnd.android.package-archive")
            .setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE)
            .setDestinationUri(Uri.fromFile(apk));
        long id = dm.enqueue(req);
        android.content.BroadcastReceiver done = new android.content.BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent intent) {
                if (intent.getLongExtra(android.app.DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id) return;
                try { c.unregisterReceiver(this); } catch (Exception ignored) {}
                boolean ok = false;
                try (Cursor q = dm.query(new android.app.DownloadManager.Query().setFilterById(id))) {
                    if (q != null && q.moveToFirst()) ok = q.getInt(q.getColumnIndexOrThrow(android.app.DownloadManager.COLUMN_STATUS)) == android.app.DownloadManager.STATUS_SUCCESSFUL;
                }
                JSObject d = new JSObject();
                d.put("ok", ok);
                notifyListeners("update", d);
                if (!ok) return;
                Uri u = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", apk);
                Intent install = new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive");
                install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(install);
            }
        };
        android.content.IntentFilter f = new android.content.IntentFilter(android.app.DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(done, f, Context.RECEIVER_EXPORTED);
        else ctx.registerReceiver(done, f);
        JSObject r = new JSObject();
        r.put("id", id);
        call.resolve(r);
    }

    @PluginMethod
    public void bioClear(PluginCall call) {
        getContext().getSharedPreferences(BIO_PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        call.resolve();
    }
}
