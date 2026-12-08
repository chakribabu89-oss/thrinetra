package com.thrinetra.safety;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.telephony.SmsManager;
import android.util.Log;
import android.widget.Toast;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Sends real SMS and best-effort backend alerts. No official emergency service is contacted automatically.
 * SMS success means handed to the carrier, not confirmed as received or read.
 */
public final class SosManager {
    private static final String TAG = "ThrinetraSos";
    private static final int LOCATION_WAIT_MS = 20_000;
    private static final long MAX_CACHED_LOCATION_AGE_MS = 2 * 60 * 1000L;
    private static volatile long lastTriggerElapsed = 0;
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();

    private final Context context;
    private final SafetyPreferences preferences;
    private final LocationManager locationManager;
    private final LocationListener locationListener;
    private final AtomicReference<Location> latestLocation = new AtomicReference<>();
    private final Handler handler = new Handler(Looper.getMainLooper());

    public SosManager(Context context) {
        this.context = context.getApplicationContext();
        this.preferences = new SafetyPreferences(this.context);
        this.locationManager = (LocationManager) this.context.getSystemService(Context.LOCATION_SERVICE);
        this.locationListener = new LocationListener() {
            @Override public void onLocationChanged(Location value) {
                if (value == null) return;
                Location current = latestLocation.get();
                if (current == null || value.getTime() >= current.getTime()) latestLocation.set(value);
            }
            @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
            @Override public void onProviderEnabled(String provider) {}
            @Override public void onProviderDisabled(String provider) {}
        };
    }

    /** Returns false when suppressed as a duplicate within 30 seconds. */
    public boolean trigger(String source) {
        long now = SystemClock.elapsedRealtime();
        synchronized (SosManager.class) {
            if (lastTriggerElapsed != 0 && now - lastTriggerElapsed < 30_000) return false;
            lastTriggerElapsed = now;
        }
        final String eventId = UUID.randomUUID().toString();
        final String timestamp = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).format(new Date());
        final String username = preferences.getUsername();
        final String contacts = preferences.getContacts();
        final String triggerSource = source == null ? "manual" : source;
        IO.execute(() -> {
            Location location = getFreshLocation();
            deliver(eventId, timestamp, username, contacts, location, triggerSource);
        });
        return true;
    }

    private void deliver(String eventId, String timestamp, String username, String contacts,
                         Location location, String source) {
        String locationText = location == null
                ? "Location unavailable. Please call or reply."
                : "My current location: https://www.google.com/maps?q=" + location.getLatitude() + "," + location.getLongitude()
                    + " (accuracy " + Math.round(location.getAccuracy()) + "m).";
        String message = "THRINETRA SOS - " + username + " needs help. " + locationText
                + " Triggered: " + timestamp + ". Reply to confirm you are safe.";
        int smsCount = 0;
        List<String> allNumbers = uniqueContacts(contacts);
        List<String> numbers = allNumbers.size() > 4 ? allNumbers.subList(0, 4) : allNumbers;
        int configuredCount = numbers.size();
        for (String number : numbers) {
            try {
                SmsManager sms = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                        ? context.getSystemService(SmsManager.class) : SmsManager.getDefault();
                if (sms == null) continue;
                ArrayList<String> parts = sms.divideMessage(message);
                if (parts.size() > 1) sms.sendMultipartTextMessage(number, null, parts, null, null);
                else sms.sendTextMessage(number, null, message, null, null);
                smsCount++;
            } catch (SecurityException | IllegalArgumentException error) {
                Log.w(TAG, "Could not hand SOS to SMS", error);
            }
        }
        enqueueBackend(eventId, timestamp, message, location, source, smsCount > 0);
        String text;
        if (smsCount > 0) {
            text = "SOS handed to SMS for " + smsCount + " contact(s). Delivery is not guaranteed.";
        } else if (configuredCount == 0) {
            text = "No trusted contacts are configured. Add a contact or call 112 now.";
        } else {
            text = "SMS permission or carrier rejected the alert. Call 112 now.";
        }
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(context, text, Toast.LENGTH_LONG).show());
    }

    static List<String> uniqueContacts(String contacts) {
        Map<String, String> unique = new LinkedHashMap<>();
        if (contacts == null) return new ArrayList<>();
        for (String raw : contacts.split("[,;\\n]")) {
            String number = raw.replaceAll("[^0-9+() -]", "").trim();
            if (number.isEmpty()) continue;
            String digits = number.replaceAll("[^0-9]", "");
            if (digits.length() == 12 && digits.startsWith("91")) digits = digits.substring(2);
            if (digits.length() < 10) continue;
            unique.putIfAbsent(digits, number);
        }
        return new ArrayList<>(unique.values());
    }

    private Location getFreshLocation() {
        Location cached = getLastKnownLocation(MAX_CACHED_LOCATION_AGE_MS);
        if (cached != null) return cached;
        if (!hasLocationPermission() || !hasEnabledLocationProvider()) return getLastKnownLocation(Long.MAX_VALUE);

        latestLocation.set(null);
        CountDownLatch latch = new CountDownLatch(1);
        handler.post(() -> {
            requestLocationUpdates();
            latch.countDown();
        });
        try {
            if (!latch.await(5, TimeUnit.SECONDS)) return getLastKnownLocation(Long.MAX_VALUE);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            return getLastKnownLocation(Long.MAX_VALUE);
        }

        long deadline = SystemClock.elapsedRealtime() + LOCATION_WAIT_MS;
        while (SystemClock.elapsedRealtime() < deadline) {
            Location fresh = latestLocation.get();
            if (fresh != null) {
                handler.post(this::removeLocationUpdates);
                return fresh;
            }
            try { Thread.sleep(400); } catch (InterruptedException error) { Thread.currentThread().interrupt(); break; }
        }
        handler.post(this::removeLocationUpdates);
        Location fresh = latestLocation.get();
        return fresh != null ? fresh : getLastKnownLocation(Long.MAX_VALUE);
    }

    private boolean hasEnabledLocationProvider() {
        if (locationManager == null) return false;
        try {
            List<String> providers = locationManager.getProviders(true);
            return providers.contains(LocationManager.GPS_PROVIDER) || providers.contains(LocationManager.NETWORK_PROVIDER);
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private void requestLocationUpdates() {
        if (locationManager == null) return;
        try {
            if (locationManager.getProviders(true).contains(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, locationListener, Looper.getMainLooper());
            }
        } catch (SecurityException | IllegalArgumentException ignored) {}
        try {
            if (locationManager.getProviders(true).contains(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 1000, 0, locationListener, Looper.getMainLooper());
            }
        } catch (SecurityException | IllegalArgumentException ignored) {}
        try {
            if (locationManager.getProviders(true).contains(LocationManager.PASSIVE_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.PASSIVE_PROVIDER, 1000, 0, locationListener, Looper.getMainLooper());
            }
        } catch (SecurityException | IllegalArgumentException ignored) {}
    }

    private void removeLocationUpdates() {
        if (locationManager != null) {
            try { locationManager.removeUpdates(locationListener); } catch (SecurityException ignored) {}
        }
    }

    private Location getLastKnownLocation(long maximumAgeMs) {
        if (locationManager == null || !hasLocationPermission()) return null;
        Location best = null;
        List<String> providers;
        try { providers = locationManager.getProviders(true); }
        catch (RuntimeException ignored) { return null; }
        long now = System.currentTimeMillis();
        for (String provider : providers) {
            try {
                Location value = locationManager.getLastKnownLocation(provider);
                if (value == null || now - value.getTime() > maximumAgeMs) continue;
                if (best == null || value.getTime() > best.getTime()) best = value;
            } catch (SecurityException | IllegalArgumentException ignored) {}
        }
        return best;
    }

    private boolean hasLocationPermission() {
        return context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void enqueueBackend(String eventId, String timestamp, String message, Location location,
                                String source, boolean smsHandedToCarrier) {
        if (preferences.getToken().isEmpty()) return;
        try {
            JSONObject body = new JSONObject();
            body.put("eventId", eventId);
            body.put("triggeredAt", timestamp);
            body.put("message", message);
            body.put("triggerSource", source);
            body.put("smsHandedToCarrier", smsHandedToCarrier);
            if (location != null) {
                body.put("latitude", location.getLatitude());
                body.put("longitude", location.getLongitude());
                body.put("accuracy", location.getAccuracy());
            }
            BackendQueue.enqueue(context, body.toString());
            BackendQueue.flush(context);
        } catch (Exception error) {
            Log.w(TAG, "Could not queue the SOS backend receipt", error);
        }
    }
}
