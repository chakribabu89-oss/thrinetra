package com.thrinetra.safety;

/** Small Java-visible bridge so the FCM service does not depend on Kotlin compilation order. */
public final class AppForegroundState {
    private static volatile boolean foreground;

    private AppForegroundState() {}

    public static boolean isForeground() {
        return foreground;
    }

    public static void setForeground(boolean value) {
        foreground = value;
    }
}
