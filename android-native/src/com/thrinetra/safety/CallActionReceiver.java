package com.thrinetra.safety;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Handles the Reject action without opening the app. */
public class CallActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (intent == null || !IncomingCallAlarm.ACTION_DECLINE.equals(intent.getAction())) return;
        String callId = intent.getStringExtra(IncomingCallAlarm.EXTRA_CALL_ID);
        IncomingCallAlarm.cancel(context, callId);
        PushTokenStore.declineCall(context, callId);
    }
}
