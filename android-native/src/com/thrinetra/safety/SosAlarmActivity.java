package com.thrinetra.safety;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Vibrator;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;

/** Full-screen warning. Manual/widget SOS needs confirmation; voice SOS is dispatched by the service. */
public class SosAlarmActivity extends Activity {
    public static String pendingSource = "manual";
    private static final int AUTO_CLOSE_MS = 120_000;
    private final Handler handler = new Handler();
    private final Runnable autoClose = this::finish;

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
        setContentView(R.layout.activity_sos_alarm);
        NotificationHelper.createChannels(this);
        Vibrator vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) {
            vibrator.vibrate(new long[]{0, 700, 400, 700, 400, 900}, -1);
        }

        TextView message = findViewById(R.id.alarm_message);
        Button send = findViewById(R.id.alarm_send);
        Button call = findViewById(R.id.alarm_call);
        Button close = findViewById(R.id.alarm_close);
        Button battery = findViewById(R.id.alarm_battery);
        call.setOnClickListener(v -> dial("112"));
        battery.setOnClickListener(v -> {
            try { startActivity(PermissionUtils.batteryOptimizationSettings(this)); }
            catch (Exception e) { Toast.makeText(this, "Open Android battery settings manually.", Toast.LENGTH_LONG).show(); }
        });
        send.setOnClickListener(v -> {
            send.setEnabled(false);
            dispatch();
        });
        close.setOnClickListener(v -> {
            new AlertDialog.Builder(this)
                    .setTitle("Close the emergency screen?")
                    .setMessage("Only close if you are safe. This does not cancel messages already handed to the SMS carrier or received by the server.")
                    .setPositiveButton("I am safe", (dialog, which) -> {
                        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                        if (manager != null) manager.cancel(NotificationHelper.SOS_NOTIFICATION_ID);
                        finish();
                    })
                    .setNegativeButton("Stay here", null).show();
        });
        handler.postDelayed(autoClose, AUTO_CLOSE_MS);

        if ("voice".equals(pendingSource)) {
            message.setText("Voice SOS dispatch requested. If you are in immediate danger, call 112 now.");
            send.setEnabled(false);
            dispatch();
        }
    }

    private void dispatch() {
        Intent intent = new Intent(this, SosDispatchReceiver.class)
                .putExtra(SosDispatchReceiver.EXTRA_SOURCE, pendingSource == null ? "manual" : pendingSource);
        sendBroadcast(intent);
        Toast.makeText(this, "SOS dispatch requested. If SMS permission is missing, call 112.", Toast.LENGTH_LONG).show();
    }

    private void dial(String number) {
        try { startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + number))); }
        catch (Exception e) { Toast.makeText(this, "Dialer unavailable. Dial " + number + " manually.", Toast.LENGTH_LONG).show(); }
    }

    @Override protected void onDestroy() {
        handler.removeCallbacks(autoClose);
        super.onDestroy();
    }
}
