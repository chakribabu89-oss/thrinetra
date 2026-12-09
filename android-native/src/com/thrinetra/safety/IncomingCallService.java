package com.thrinetra.safety;

import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

/** Keeps the incoming-call ringtone, vibration and CPU awake after FCM closes. */
public final class IncomingCallService extends Service {
    public static final String ACTION_START = "com.thrinetra.safety.INCOMING_CALL_START";
    public static final String EXTRA_PAYLOAD = "incoming_call_payload";
    private static final String TAG = "ThrinetraIncomingCall";
    private static final long RING_TIMEOUT_MS = 45_000L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wakeLock;
    private String callId;

    private final Runnable stopRinging = () -> {
        String expiredCallId = callId;
        IncomingCallAlarm.cancel(getApplicationContext(), expiredCallId);
        stopSelf();
    };

    @Override public void onCreate() {
        super.onCreate();
        PowerManager manager = (PowerManager) getSystemService(POWER_SERVICE);
        if (manager != null) {
            wakeLock = manager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "thrinetra:incoming-call");
            wakeLock.setReferenceCounted(false);
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || !ACTION_START.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        callId = intent.getStringExtra(IncomingCallAlarm.EXTRA_CALL_ID);
        if (callId == null || callId.isEmpty()) {
            stopSelf();
            return START_NOT_STICKY;
        }
        String callerName = intent.getStringExtra(IncomingCallAlarm.EXTRA_CALLER_NAME);
        String payload = intent.getStringExtra(EXTRA_PAYLOAD);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    startForeground(IncomingCallAlarm.NOTIFICATION_ID,
                            IncomingCallAlarm.buildNotification(this, callId, callerName),
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
                } catch (RuntimeException microphoneError) {
                    // Ringing must still work if microphone permission is absent.
                    startForeground(IncomingCallAlarm.NOTIFICATION_ID,
                            IncomingCallAlarm.buildNotification(this, callId, callerName),
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                }
            } else {
                startForeground(IncomingCallAlarm.NOTIFICATION_ID,
                        IncomingCallAlarm.buildNotification(this, callId, callerName));
            }
        } catch (RuntimeException error) {
            Log.w(TAG, "Android refused the incoming-call foreground service", error);
        }

        if (wakeLock != null && !wakeLock.isHeld()) {
            try { wakeLock.acquire(RING_TIMEOUT_MS + 5_000L); } catch (RuntimeException ignored) {}
        }
        IncomingCallAlarm.startRinging(this, callId, callerName, payload);
        handler.removeCallbacks(stopRinging);
        handler.postDelayed(stopRinging, RING_TIMEOUT_MS);
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        handler.removeCallbacks(stopRinging);
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        IncomingCallAlarm.get().stopRingingInternal();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
