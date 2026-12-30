package app.morsiv.android;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Person;
import android.content.Intent;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * Native Android FCM data-only messaging service waking Morsiv even when killed:
 * - message: grouped notification on channel `morsiv_messages`
 * - incoming_call: pings /api/call-ack immediately + posts CallStyle / fullScreenIntent notification
 * - call_cancel: cancels ringing notification and stops CallForegroundService
 */
public class MorsivFirebaseMessagingService extends FirebaseMessagingService {
    private static final String CH_MESSAGES = "morsiv_messages";
    private static final String CH_CALLS = "morsiv_calls";
    private static final String CH_SOCIAL = "morsiv_social";
    private static final int CALL_NOTIF_ID = 9910;

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        if (data == null || data.isEmpty()) return;

        ensureChannels();
        String type = data.get("type");
        if (type == null) return;

        switch (type) {
            case "message":
                showMessageNotification(data);
                break;
            case "incoming_call":
                handleIncomingCall(data);
                break;
            case "call_cancel":
                cancelIncomingCall();
                break;
            case "social":
            default:
                showSocialNotification(data);
                break;
        }
    }

    private void showMessageNotification(Map<String, String> data) {
        String title = data.get("title") != null ? data.get("title") : "New message";
        String body = data.get("body") != null ? data.get("body") : "Open Morsiv to read";
        String chatId = data.get("chatId");

        Intent intent = new Intent(this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (chatId != null) intent.putExtra("chatId", chatId);
        PendingIntent pi = PendingIntent.getActivity(
                this,
                chatId != null ? chatId.hashCode() : 101,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(this, CH_MESSAGES)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setGroup("morsiv_messages_group")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build();

        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.notify((chatId != null ? chatId.hashCode() : (int) System.currentTimeMillis()), notif);
        }
    }

    private void handleIncomingCall(Map<String, String> data) {
        String callId = data.get("callId");
        String callerName = data.get("callerName") != null ? data.get("callerName") : "Someone";
        String callType = data.get("callType") != null ? data.get("callType") : "audio";
        String ackUrl = data.get("ackUrl");
        String calleeUid = data.get("calleeUid");

        // 1. Acknowledge ringing state in background so caller switches to "Ringing..."
        if (callId != null && ackUrl != null && !ackUrl.isEmpty()) {
            new Thread(() -> pingCallAck(ackUrl, callId, calleeUid)).start();
        }

        Intent answerIntent = new Intent(this, MainActivity.class);
        answerIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (callId != null) answerIntent.putExtra("callId", callId);
        answerIntent.putExtra("callAction", "answer");
        PendingIntent answerPi = PendingIntent.getActivity(
                this,
                201,
                answerIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent declineIntent = new Intent(this, MainActivity.class);
        declineIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (callId != null) declineIntent.putExtra("callId", callId);
        declineIntent.putExtra("callAction", "decline");
        PendingIntent declinePi = PendingIntent.getActivity(
                this,
                202,
                declineIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent fullScreenIntent = new Intent(this, MainActivity.class);
        fullScreenIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (callId != null) fullScreenIntent.putExtra("callId", callId);
        PendingIntent fullScreenPi = PendingIntent.getActivity(
                this,
                203,
                fullScreenIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) return;

        boolean canFullScreen = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            canFullScreen = nm.canUseFullScreenIntent();
        }

        Uri ringtone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        Notification notif;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Person caller = new Person.Builder().setName(callerName).setImportant(true).build();
            Notification.Builder b = new Notification.Builder(this, CH_CALLS)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle("Incoming " + ("video".equals(callType) ? "video" : "voice") + " call")
                    .setContentText(callerName)
                    .setStyle(Notification.CallStyle.forIncomingCall(caller, declinePi, answerPi))
                    .setCategory(Notification.CATEGORY_CALL)
                    .setOngoing(true)
                    .setAutoCancel(false);
            if (canFullScreen) {
                b.setFullScreenIntent(fullScreenPi, true);
            } else {
                b.setContentIntent(fullScreenPi);
            }
            notif = b.build();
        } else {
            NotificationCompat.Builder b = new NotificationCompat.Builder(this, CH_CALLS)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle("Incoming " + ("video".equals(callType) ? "video" : "voice") + " call")
                    .setContentText(callerName)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setCategory(NotificationCompat.CATEGORY_CALL)
                    .setSound(ringtone)
                    .setOngoing(true)
                    .addAction(0, "Decline", declinePi)
                    .addAction(0, "Answer", answerPi)
                    .setFullScreenIntent(fullScreenPi, true);
            notif = b.build();
        }

        nm.notify(CALL_NOTIF_ID, notif);
    }

    private void cancelIncomingCall() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.cancel(CALL_NOTIF_ID);
        }
        try {
            stopService(new Intent(this, CallForegroundService.class));
        } catch (Exception ignored) {
        }
    }

    private void showSocialNotification(Map<String, String> data) {
        String title = data.get("title") != null ? data.get("title") : "Morsiv";
        String body = data.get("body") != null ? data.get("body") : "";
        Intent intent = new Intent(this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
                this,
                301,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(this, CH_SOCIAL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build();

        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.notify((int) (System.currentTimeMillis() & 0xfffffff), notif);
        }
    }

    private void pingCallAck(String ackUrl, String callId, String calleeUid) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(ackUrl).openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(4000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            String body = "{\"callId\":\"" + callId + "\",\"calleeUid\":\"" + (calleeUid != null ? calleeUid : "") + "\"}";
            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.getBytes(StandardCharsets.UTF_8));
            }
            conn.getResponseCode();
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void ensureChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm == null) return;
            if (nm.getNotificationChannel(CH_MESSAGES) == null) {
                NotificationChannel ch = new NotificationChannel(CH_MESSAGES, "Messages", NotificationManager.IMPORTANCE_HIGH);
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
            if (nm.getNotificationChannel(CH_CALLS) == null) {
                NotificationChannel ch = new NotificationChannel(CH_CALLS, "Incoming Calls", NotificationManager.IMPORTANCE_HIGH);
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
            if (nm.getNotificationChannel(CH_SOCIAL) == null) {
                NotificationChannel ch = new NotificationChannel(CH_SOCIAL, "Social Activity", NotificationManager.IMPORTANCE_DEFAULT);
                nm.createNotificationChannel(ch);
            }
        }
    }
}
