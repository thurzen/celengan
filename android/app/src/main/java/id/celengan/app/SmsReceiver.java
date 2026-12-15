package id.celengan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;

/** New SMS from banks (only after the user allows SMS access). Queued on the phone for Celengan. */
public class SmsReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        try {
            SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
            if (parts == null || parts.length == 0) return;
            StringBuilder sb = new StringBuilder();
            for (SmsMessage m : parts) sb.append(m.getMessageBody());
            String from = parts[0].getDisplayOriginatingAddress();
            String body = sb.toString();
            if (!Captures.looksLikeTransaction(body)) return;
            if (!Captures.add(ctx, "sms", from, null, body)) return;
            Captures.alert(ctx, from, body);
            Widget.badge(ctx);
        } catch (Exception ignored) {
        }
    }
}
