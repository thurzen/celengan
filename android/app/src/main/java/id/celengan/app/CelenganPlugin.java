package id.celengan.app;

import android.Manifest;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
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
    permissions = { @Permission(alias = "sms", strings = { Manifest.permission.READ_SMS, Manifest.permission.RECEIVE_SMS }) }
)
public class CelenganPlugin extends Plugin {
    static String pendingAction = null;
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

    // ---------- share a file (backup, CSV) ----------
    @PluginMethod
    public void shareFile(PluginCall call) {
        try {
            String name = call.getString("name", "celengan.json");
            String content = call.getString("content", "");
            String mime = call.getString("mime", "application/json");
            File dir = new File(getContext().getCacheDir(), "share");
            dir.mkdirs();
            File f = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(content.getBytes(StandardCharsets.UTF_8)); }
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

    @PluginMethod
    public void bioClear(PluginCall call) {
        getContext().getSharedPreferences(BIO_PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        call.resolve();
    }
}
