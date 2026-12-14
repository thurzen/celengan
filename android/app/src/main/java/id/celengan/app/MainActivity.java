package id.celengan.app;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CelenganPlugin.class);
        super.onCreate(savedInstanceState);
        handle(getIntent(), false);
        // Back (button or edge swipe) never closes the app: the web side closes the top sheet/page,
        // then menus, then returns to Beranda. Leaving the app is only via home / swipe up.
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) return;
                getBridge().getWebView().evaluateJavascript("window.__celenganBack ? window.__celenganBack() : history.back()", null);
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handle(intent, true);
    }

    // widget buttons ("+", "waiting") and shared text from other apps
    private void handle(Intent intent, boolean live) {
        if (intent == null) return;
        String action = intent.getStringExtra("celengan_action");
        String type = intent.getType() == null ? "" : intent.getType();
        if (action == null && Intent.ACTION_SEND.equals(intent.getAction()) && "text/plain".equals(type)) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text != null) action = "share:" + text;
        }
        // images and PDFs (e-tickets, receipts, statements) shared from other apps
        if (action == null && (type.startsWith("image/") || type.equals("application/pdf"))) {
            java.util.List<android.net.Uri> uris = new java.util.ArrayList<>();
            if (Intent.ACTION_SEND.equals(intent.getAction())) {
                android.net.Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (u != null) uris.add(u);
            } else if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
                java.util.ArrayList<android.net.Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (list != null) uris.addAll(list);
            }
            if (!uris.isEmpty()) {
                synchronized (CelenganPlugin.sharedUris) { CelenganPlugin.sharedUris.clear(); CelenganPlugin.sharedUris.addAll(uris); }
                action = "sharefiles";
            }
        }
        if (action == null) return;
        intent.removeExtra("celengan_action");
        CelenganPlugin.pendingAction = action;
        if (live && getBridge() != null) {
            PluginHandle h = getBridge().getPlugin("CelenganNative");
            if (h != null) ((CelenganPlugin) h.getInstance()).fireAction(action);
        }
    }
}
