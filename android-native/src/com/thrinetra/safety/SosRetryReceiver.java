package com.thrinetra.safety;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Best-effort retry for queued server receipts. SMS is never repeated automatically. */
public class SosRetryReceiver extends BroadcastReceiver {
    public static final String ACTION_RETRY = "com.thrinetra.safety.RETRY_SOS";

    @Override public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_RETRY.equals(intent.getAction())) return;
        new Thread(() -> BackendQueue.flush(context.getApplicationContext())).start();
    }
}
