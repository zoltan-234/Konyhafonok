package hu.sajat.receptapp;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;

/** Az időzítő lejárata: ismétlődve csilingelő, ébresztő-hangú értesítés, Leállítás gombbal. */
public class AlarmReceiver extends BroadcastReceiver {
    static final String FIRE = "hu.sajat.receptapp.ALARM_FIRE";
    static final String STOP = "hu.sajat.receptapp.ALARM_STOP";
    static final String CHANNEL = "idozito-csengo";
    static final long RING_MS = 60_000;

    @Override
    public void onReceive(Context ctx, Intent intent) {
        int nid = intent.getIntExtra("nid", 0);
        if (STOP.equals(intent.getAction())) {
            stop(ctx, nid);
            return;
        }
        if (!FIRE.equals(intent.getAction())) return;
        String title = intent.getStringExtra("title");
        try {
            AlarmService.start(ctx, nid, title);
        } catch (Exception e) {
            // a rendszer nem engedte a szolgáltatást (pl. pontatlan ébresztésből): sima, csengő értesítés
            ring(ctx, nid, title);
        }
    }

    static void stop(Context ctx, int nid) {
        AlarmService.stop(ctx, nid);
        ctx.getSystemService(NotificationManager.class).cancel(nid);
    }

    static void ensureChannel(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Időzítő csengés", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Lejárt időzítő: ismétlődő csengés, néma módban is");
        // ébresztő-hangként szól: a néma mód nem némítja el
        ch.setSound(Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.csengo),
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] { 0, 600, 400, 600 });
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    static void ring(Context ctx, int nid, String title) {
        ensureChannel(ctx);
        Notification n = builder(ctx, CHANNEL, nid, title).build();
        // ismétli a hangot, amíg le nem állítják (vagy le nem jár a RING_MS)
        n.flags |= Notification.FLAG_INSISTENT;
        if (Build.VERSION.SDK_INT < 33 || ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            ctx.getSystemService(NotificationManager.class).notify(nid, n);
        }
    }

    static NotificationCompat.Builder builder(Context ctx, String channel, int nid, String title) {
        String t = title != null ? title : "Lejárt az időzítő";
        int imm = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

        Intent open = new Intent(ctx, MainActivity.class).putExtra(AlarmPlugin.OPEN_TIMERS, true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Intent full = new Intent(ctx, AlarmActivity.class).putExtra("nid", nid).putExtra("title", t)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        Intent stop = new Intent(ctx, AlarmReceiver.class).setAction(STOP).putExtra("nid", nid);

        return new NotificationCompat.Builder(ctx, channel)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(t)
            .setContentText("Lejárt az időzítő")
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setTimeoutAfter(RING_MS)
            .setContentIntent(PendingIntent.getActivity(ctx, nid, open, imm))
            .setFullScreenIntent(PendingIntent.getActivity(ctx, nid, full, imm), true)
            .addAction(0, "Leállítás", PendingIntent.getBroadcast(ctx, nid, stop, imm));
    }
}
