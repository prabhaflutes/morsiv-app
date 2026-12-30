package app.morsiv.android;

import android.Manifest;
import android.app.NotificationManager;
import android.app.PictureInPictureParams;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.Rational;
import android.view.WindowManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;

/**
 * Native Capacitor plugin for Android AudioManager voice routing (Earpiece / Speaker /
 * Wired Headset / Bluetooth preferring BLE Headset over SCO), Proximity Screen-Off WakeLock,
 * Keep-Screen-On, Picture-in-Picture mode, and Background Call Settings shortcut.
 */
@CapacitorPlugin(name = "CallAudio")
public class CallAudioPlugin extends Plugin {
    private AudioManager audioManager;
    private PowerManager.WakeLock proximityLock;
    private AudioFocusRequest focusRequest;
    private ToneGenerator ringbackTone;
    private Ringtone incomingRingtone;
    private int savedAudioMode = AudioManager.MODE_NORMAL;
    private boolean savedSpeaker = false;
    private boolean activeCallMode = false;

    private AudioManager getAudioManager() {
        if (audioManager == null) {
            audioManager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        }
        return audioManager;
    }

    @PluginMethod
    public void startRingback(PluginCall call) {
        try {
            stopRingbackInternal();
            ringbackTone = new ToneGenerator(AudioManager.STREAM_VOICE_CALL, 80);
            ringbackTone.startTone(ToneGenerator.TONE_SUP_RINGTONE);
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void stopRingback(PluginCall call) {
        stopRingbackInternal();
        call.resolve();
    }

    @PluginMethod
    public void startRingtone(PluginCall call) {
        try {
            stopRingtoneInternal();
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            incomingRingtone = RingtoneManager.getRingtone(getContext(), uri);
            if (incomingRingtone != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    incomingRingtone.setLooping(true);
                }
                incomingRingtone.play();
            }
            Vibrator vib = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            if (vib != null && vib.hasVibrator()) {
                long[] pattern = new long[]{0, 600, 400, 600};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vib.vibrate(VibrationEffect.createWaveform(pattern, 0));
                } else {
                    vib.vibrate(pattern, 0);
                }
            }
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void stopRingtone(PluginCall call) {
        stopRingtoneInternal();
        call.resolve();
    }

    @PluginMethod
    public void clearChatNotification(PluginCall call) {
        String chatId = call.getString("chatId", "");
        if (chatId != null && !chatId.isEmpty()) {
            try {
                MorsivFirebaseMessagingService.clearChatStack(chatId);
                NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.cancel(chatId.hashCode());
                }
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    private void stopRingbackInternal() {
        try {
            if (ringbackTone != null) {
                ringbackTone.stopTone();
                ringbackTone.release();
                ringbackTone = null;
            }
        } catch (Exception ignored) {
            ringbackTone = null;
        }
    }

    private void stopRingtoneInternal() {
        try {
            if (incomingRingtone != null) {
                incomingRingtone.stop();
                incomingRingtone = null;
            }
            Vibrator vib = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            if (vib != null) vib.cancel();
        } catch (Exception ignored) {
            incomingRingtone = null;
        }
    }

    @PluginMethod
    public void startCallAudio(PluginCall call) {
        String callType = call.getString("type", "audio");
        boolean isVideo = "video".equals(callType);
        AudioManager am = getAudioManager();
        if (am != null) {
            if (!activeCallMode) {
                savedAudioMode = am.getMode();
                savedSpeaker = am.isSpeakerphoneOn();
                activeCallMode = true;
            }
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            requestVoiceFocus(am);

            String defaultRoute = isVideo ? "speaker" : "earpiece";
            if (!isVideo && hasExternalAudioDevice(am)) {
                defaultRoute = hasBluetoothDevice(am) ? "bluetooth" : "headset";
            }
            applyRouteInternal(am, defaultRoute);
            updateProximityInternal("earpiece".equals(defaultRoute) && !isVideo);
        }
        setKeepScreenOnInternal(isVideo);
        call.resolve(buildRoutesPayload());
    }

    @PluginMethod
    public void stopCallAudio(PluginCall call) {
        stopRingbackInternal();
        stopRingtoneInternal();
        AudioManager am = getAudioManager();
        if (am != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                am.clearCommunicationDevice();
            } else {
                am.stopBluetoothSco();
                am.setBluetoothScoOn(false);
                am.setSpeakerphoneOn(savedSpeaker);
            }
            am.setMode(savedAudioMode);
            abandonVoiceFocus(am);
        }
        activeCallMode = false;
        updateProximityInternal(false);
        setKeepScreenOnInternal(false);
        call.resolve();
    }

    @PluginMethod
    public void setAudioRoute(PluginCall call) {
        String route = call.getString("route", "earpiece");
        boolean isVideo = Boolean.TRUE.equals(call.getBoolean("isVideo", false));
        AudioManager am = getAudioManager();
        if (am != null) {
            applyRouteInternal(am, route);
            updateProximityInternal("earpiece".equals(route) && !isVideo);
        }
        call.resolve(buildRoutesPayload());
    }

    @PluginMethod
    public void getAvailableRoutes(PluginCall call) {
        call.resolve(buildRoutesPayload());
    }

    @PluginMethod
    public void setKeepScreenOn(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        setKeepScreenOnInternal(on);
        call.resolve();
    }

    @PluginMethod
    public void enterPipMode(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                try {
                    PictureInPictureParams params = new PictureInPictureParams.Builder()
                            .setAspectRatio(new Rational(9, 16))
                            .build();
                    boolean entered = getActivity().enterPictureInPictureMode(params);
                    JSObject res = new JSObject();
                    res.put("entered", entered);
                    call.resolve(res);
                } catch (Exception e) {
                    call.reject("PiP failed: " + e.getMessage());
                }
            });
        } else {
            JSObject res = new JSObject();
            res.put("entered", false);
            call.resolve(res);
        }
    }

    @PluginMethod
    public void openCallSettings(PluginCall call) {
        String kind = call.getString("kind", "app");
        try {
            Intent intent;
            if ("fullscreen".equals(kind) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            } else if ("battery".equals(kind) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open settings");
        }
    }

    private void applyRouteInternal(AudioManager am, String route) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            List<AudioDeviceInfo> devices = am.getAvailableCommunicationDevices();
            AudioDeviceInfo target = null;

            if ("bluetooth".equals(route)) {
                // Prefer BLE Headset before classic Bluetooth SCO for lower voice lag
                for (AudioDeviceInfo d : devices) {
                    if (d.getType() == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                        target = d;
                        break;
                    }
                }
                if (target == null) {
                    for (AudioDeviceInfo d : devices) {
                        if (d.getType() == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                            target = d;
                            break;
                        }
                    }
                }
            } else if ("headset".equals(route)) {
                for (AudioDeviceInfo d : devices) {
                    int t = d.getType();
                    if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                            || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                            || t == AudioDeviceInfo.TYPE_USB_HEADSET) {
                        target = d;
                        break;
                    }
                }
            } else if ("speaker".equals(route)) {
                for (AudioDeviceInfo d : devices) {
                    if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                        target = d;
                        break;
                    }
                }
            } else {
                for (AudioDeviceInfo d : devices) {
                    if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                        target = d;
                        break;
                    }
                }
            }

            if (target != null) {
                am.setCommunicationDevice(target);
            }
        } else {
            if ("bluetooth".equals(route)) {
                am.setSpeakerphoneOn(false);
                am.startBluetoothSco();
                am.setBluetoothScoOn(true);
            } else if ("speaker".equals(route)) {
                am.stopBluetoothSco();
                am.setBluetoothScoOn(false);
                am.setSpeakerphoneOn(true);
            } else {
                am.stopBluetoothSco();
                am.setBluetoothScoOn(false);
                am.setSpeakerphoneOn(false);
            }
        }
    }

    private void requestVoiceFocus(AudioManager am) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .build();
            am.requestAudioFocus(focusRequest);
        }
    }

    private void abandonVoiceFocus(AudioManager am) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
            am.abandonAudioFocusRequest(focusRequest);
            focusRequest = null;
        }
    }

    private boolean hasExternalAudioDevice(AudioManager am) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                int t = d.getType();
                if (t == AudioDeviceInfo.TYPE_BLE_HEADSET
                        || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                        || t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                        || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                        || t == AudioDeviceInfo.TYPE_USB_HEADSET) {
                    return true;
                }
            }
        }
        return false;
    }

    private boolean hasBluetoothDevice(AudioManager am) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                int t = d.getType();
                if (t == AudioDeviceInfo.TYPE_BLE_HEADSET || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                    return true;
                }
            }
        }
        return false;
    }

    private void updateProximityInternal(boolean enable) {
        try {
            if (enable) {
                if (proximityLock == null) {
                    PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
                    if (pm != null && pm.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) {
                        proximityLock = pm.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "morsiv:proximity");
                    }
                }
                if (proximityLock != null && !proximityLock.isHeld()) {
                    proximityLock.acquire(60 * 60 * 1000L);
                }
            } else {
                if (proximityLock != null && proximityLock.isHeld()) {
                    proximityLock.release();
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void setKeepScreenOnInternal(boolean on) {
        if (getActivity() == null) return;
        getActivity().runOnUiThread(() -> {
            if (on) {
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    private JSObject buildRoutesPayload() {
        JSObject out = new JSObject();
        JSArray routes = new JSArray();
        routes.put("earpiece");
        routes.put("speaker");
        String btName = null;
        String activeRoute = "earpiece";

        AudioManager am = getAudioManager();
        if (am != null) {
            boolean hasBtPerm = Build.VERSION.SDK_INT < Build.VERSION_CODES.S
                    || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT)
                    == PackageManager.PERMISSION_GRANTED;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                boolean hasHeadset = false;
                boolean hasBt = false;
                for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                    int t = d.getType();
                    if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                            || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                            || t == AudioDeviceInfo.TYPE_USB_HEADSET) {
                        hasHeadset = true;
                    }
                    if ((t == AudioDeviceInfo.TYPE_BLE_HEADSET || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) && hasBtPerm) {
                        hasBt = true;
                        if (d.getProductName() != null) btName = d.getProductName().toString();
                    }
                }
                if (hasHeadset) routes.put("headset");
                if (hasBt) routes.put("bluetooth");

                AudioDeviceInfo current = am.getCommunicationDevice();
                if (current != null) {
                    int ct = current.getType();
                    if (ct == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) activeRoute = "speaker";
                    else if (ct == AudioDeviceInfo.TYPE_BLE_HEADSET || ct == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) activeRoute = "bluetooth";
                    else if (ct == AudioDeviceInfo.TYPE_WIRED_HEADSET || ct == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || ct == AudioDeviceInfo.TYPE_USB_HEADSET) activeRoute = "headset";
                    else activeRoute = "earpiece";
                }
            } else {
                activeRoute = am.isSpeakerphoneOn() ? "speaker" : "earpiece";
            }
        }

        out.put("routes", routes);
        out.put("active", activeRoute);
        if (btName != null) out.put("bluetoothName", btName);
        return out;
    }
}
