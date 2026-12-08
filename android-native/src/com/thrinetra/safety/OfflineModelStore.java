package com.thrinetra.safety;

import android.content.Context;
import android.content.res.AssetManager;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Extracts the bundled Vosk model once into private app storage. No network is used. */
final class OfflineModelStore {
    private static final String ASSET_PATH = "model-en-us";
    private static final String MODEL_VERSION = "0.15";
    private static final String MARKER = ".thrinetra-model-version";

    private OfflineModelStore() {}

    static synchronized String ensureModel(Context context) throws IOException {
        File target = new File(new File(context.getNoBackupFilesDir(), "vosk-models"),
                "vosk-model-small-en-us-" + MODEL_VERSION);
        File marker = new File(target, MARKER);
        if (target.isDirectory() && MODEL_VERSION.equals(read(marker))
                && new File(target, "am/final.mdl").isFile()
                && new File(target, "graph/HCLr.fst").isFile()) {
            return target.getAbsolutePath();
        }

        deleteRecursively(target);
        if (!target.mkdirs() && !target.isDirectory()) {
            throw new IOException("Could not create the offline voice-model directory.");
        }
        try {
            copyAssets(context.getAssets(), ASSET_PATH, target);
            write(marker, MODEL_VERSION);
            return target.getAbsolutePath();
        } catch (IOException error) {
            deleteRecursively(target);
            throw error;
        }
    }

    private static void copyAssets(AssetManager assets, String path, File target) throws IOException {
        String[] children = assets.list(path);
        if (children == null) throw new IOException("Missing voice-model asset: " + path);
        if (children.length == 0) {
            copyFile(assets, path, new File(target, path.substring(path.lastIndexOf('/') + 1)));
            return;
        }
        for (String child : children) {
            String childPath = path + "/" + child;
            String[] grandchildren = assets.list(childPath);
            if (grandchildren != null && grandchildren.length > 0) {
                File directory = new File(target, child);
                if (!directory.mkdirs() && !directory.isDirectory()) {
                    throw new IOException("Could not create voice-model directory: " + child);
                }
                copyAssets(assets, childPath, directory);
            } else {
                copyFile(assets, childPath, new File(target, child));
            }
        }
    }

    private static void copyFile(AssetManager assets, String source, File target) throws IOException {
        try (InputStream input = assets.open(source);
             OutputStream output = new FileOutputStream(target)) {
            byte[] buffer = new byte[64 * 1024];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
        }
    }

    private static String read(File file) throws IOException {
        if (!file.isFile()) return "";
        try (InputStream input = new FileInputStream(file)) {
            byte[] data = new byte[64];
            int count = input.read(data);
            return count <= 0 ? "" : new String(data, 0, count, StandardCharsets.UTF_8).trim();
        }
    }

    private static void write(File file, String value) throws IOException {
        try (OutputStream output = new FileOutputStream(file)) {
            output.write(value.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static boolean deleteRecursively(File file) {
        if (file == null || !file.exists()) return true;
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) deleteRecursively(child);
        }
        return file.delete() || !file.exists();
    }
}
