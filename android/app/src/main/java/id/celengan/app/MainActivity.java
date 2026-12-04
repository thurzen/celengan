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
        if (action == null && Intent.ACTION_SEND.equals(intent.getAction()) && "text/plain".equals(intent.getType())) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text != null) action = "share:" + text;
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
