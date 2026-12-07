package com.thrinetra.safety;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.widget.Toast;

/** Single dispatch point with an explicit app-specific action. Not exported. */
public class SosDispatchReceiver extends BroadcastReceiver {
    public static final String ACTION_DISPATCH = "com.thrinetra.safety.DISPATCH_SOS";
    public static final String EXTRA_SOURCE = "source";

    @Override public void onReceive(Context context, Intent intent) {
        String source = intent == null ? "manual" : intent.getStringExtra(EXTRA_SOURCE);
        boolean accepted = new SosManager(context).trigger(source == null ? "manual" : source);
        if (!accepted) {
            Toast.makeText(context, "SOS was already triggered in the last 30 seconds.", Toast.LENGTH_SHORT).show();
        }
    }
}
