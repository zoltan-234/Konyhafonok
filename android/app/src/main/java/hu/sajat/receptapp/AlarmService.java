package hu.sajat.receptapp;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;
import java.util.HashSet;
import java.util.Set;

/** Csengés néma módban is: maga játssza a hangot ébresztő-hangként, 1 percig vagy Leállításig. */
// shortcut: egyszerre csak egy csengés szól; ha közben lejár egy másik időzítő, annak értesítése is kint marad, a Leállítás mindet leveszi
public class AlarmService extends Service {
    static final String CHANNEL = "idozito-riaszto";
    private final Handler h = new Handler(Looper.getMainLooper());
    /** a most csengő időzítők (a szolgáltatás életéig) */
    private static final Set<Integer> nids = new HashSet<>();
    private MediaPlayer player;

    static void start(Context ctx, int nid, String title) {
        Intent i = new Intent(ctx, AlarmService.class).setAction(AlarmReceiver.FIRE).putExtra("nid", nid).putExtra("title", title);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i);
    }

    /** Csak akkor hallgat el, ha ez az időzítő csenget (egy másik szüneteltetése ne némítsa). */
    static void stop(Context ctx, int nid) {
        if (nids.contains(nid)) ctx.stopService(new Intent(ctx, AlarmService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || !AlarmReceiver.FIRE.equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        int nid = intent.getIntExtra("nid", 0);
        Notification n = build(this, nid, intent.getStringExtra("title"));
        if (Build.VERSION.SDK_INT >= 29) startForeground(nid, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(nid, n);
        nids.add(nid);
        play();
        h.removeCallbacksAndMessages(null);
        h.postDelayed(this::stopSelf, AlarmReceiver.RING_MS);
        return START_NOT_STICKY;
    }

    private void play() {
        if (player != null) return;
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            player.setDataSource(this, Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.csengo));
            player.setLooping(true);
            player.prepare();
            player.start();
        } catch (Exception e) {
            if (player != null) player.release();
            player = null;
        }
        // rezgés csak VIBRATE engedéllyel (manifest); nélküle csak a hang szól
        Vibrator v = getSystemService(Vibrator.class);
        if (v != null && checkSelfPermission(android.Manifest.permission.VIBRATE) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            v.vibrate(VibrationEffect.createWaveform(new long[] { 0, 600, 400, 600, 1200 }, 0),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        }
    }

    @Override
    public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (player != null) { player.stop(); player.release(); player = null; }
        Vibrator v = getSystemService(Vibrator.class);
        if (v != null && checkSelfPermission(android.Manifest.permission.VIBRATE) == android.content.pm.PackageManager.PERMISSION_GRANTED) v.cancel();
        stopForeground(STOP_FOREGROUND_REMOVE);
        NotificationManager nm = getSystemService(NotificationManager.class);
        for (int nid : nids) nm.cancel(nid);
        nids.clear();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    /** Hangtalan csatorna: a hangot a szolgáltatás adja, így nem szól kétszer. */
    static Notification build(Context ctx, int nid, String title) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Időzítő riasztás", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Lejárt időzítő; a csengést az app játssza, néma módban is");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        return AlarmReceiver.builder(ctx, CHANNEL, nid, title).setOngoing(true).build();
    }
}
