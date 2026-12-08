package com.thrinetra.safety;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;

/** Lock-screen/full-screen incoming call screen. Answer hands the call to the WebView. */
public class IncomingCallActivity extends Activity {
    public static final String EXTRA_CALL_ID = "incoming_call_id";
    private static final long AUTO_CLOSE_MS = 45_000;
    private final Handler handler = new Handler();
    private final Runnable autoClose = () -> {
        String callId = getIntent().getStringExtra(EXTRA_CALL_ID);
        IncomingCallAlarm.cancel(this, callId);
        finish();
    };
    private String callId;

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager keyguard = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (keyguard != null) keyguard.requestDismissKeyguard(this, null);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(R.layout.activity_incoming_call);

        callId = getIntent().getStringExtra(EXTRA_CALL_ID);
        if (callId == null || callId.isEmpty()) {
            finish();
            return;
        }
        String callerName = getIntent().getStringExtra(IncomingCallAlarm.EXTRA_CALLER_NAME);
        if (callerName == null || callerName.trim().isEmpty()) callerName = "Nearby member";
        TextView avatar = findViewById(R.id.incoming_avatar);
        TextView name = findViewById(R.id.incoming_name);
        name.setText(callerName);
        avatar.setText(initials(callerName));

        String pending = IncomingCallAlarm.consumePendingCall(this);
        if (pending != null) {
            try {
                org.json.JSONObject json = new org.json.JSONObject(pending);
                IncomingCallAlarm.start(this, callId, callerName, pending);
            } catch (Exception ignored) {
                IncomingCallAlarm.start(this, callId, callerName, null);
            }
        }

        findViewById(R.id.incoming_decline).setOnClickListener(view -> {
            Intent decline = new Intent(this, CallActionReceiver.class)
                    .setAction(IncomingCallAlarm.ACTION_DECLINE)
                    .putExtra(IncomingCallAlarm.EXTRA_CALL_ID, callId);
            sendBroadcast(decline);
            finish();
        });
        findViewById(R.id.incoming_answer).setOnClickListener(view -> {
            IncomingCallAlarm.dismiss(this, callId, false);
            startActivity(new Intent()
                    .setClassName(this, "com.thrinetra.safety.MainActivity")
                    .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    .putExtra(EXTRA_CALL_ID, callId));
            finish();
        });
        handler.postDelayed(autoClose, AUTO_CLOSE_MS);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    @Override protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    private static String initials(String name) {
        String[] parts = name.trim().split("\\s+");
        String value = "";
        for (String part : parts) {
            if (!part.isEmpty()) value += part.charAt(0);
            if (value.length() == 2) break;
        }
        return value.toUpperCase();
    }
}
