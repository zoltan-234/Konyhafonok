package hu.sajat.receptapp;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Az időzítő natív riasztása: ütemezés, visszavonás, engedélyek (értesítés, pontos ébresztés, teljes képernyő). */
// shortcut: a telefon újraindítása után a beütemezett riasztások elvesznek; BOOT_COMPLETED-fogadóval lehetne pótolni
@CapacitorPlugin(name = "Alarm", permissions = @Permission(alias = AlarmPlugin.NOTIFY, strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class AlarmPlugin extends Plugin {
    static final String OPEN_TIMERS = "openTimers";
    static final String NOTIFY = "notify";

    private PendingIntent fireIntent(int nid, String title) {
        Intent i = new Intent(getContext(), AlarmReceiver.class).setAction(AlarmReceiver.FIRE).putExtra("nid", nid);
        if (title != null) i.putExtra("title", title);
        return PendingIntent.getBroadcast(getContext(), nid, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        Integer nid = call.getInt("nid");
        Long at = call.getLong("at");
        if (nid == null || at == null) { call.reject("hiányzó adat"); return; }
        Context ctx = getContext();
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        // újraütemezés (pl. +1 perc csengés közben): ez az időzítő most nem csenget
        AlarmReceiver.stop(ctx, nid);
        PendingIntent pi = fireIntent(nid, call.getString("title"));
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
                Intent show = new Intent(ctx, MainActivity.class).putExtra(OPEN_TIMERS, true);
                PendingIntent showPi = PendingIntent.getActivity(ctx, nid, show, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showPi), pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        } catch (SecurityException e) {
            // pontos ébresztés nincs engedve: pontatlanul (pár percet késhet)
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        Integer nid = call.getInt("nid");
        if (nid == null) { call.reject("hiányzó adat"); return; }
        getContext().getSystemService(AlarmManager.class).cancel(fireIntent(nid, null));
        AlarmReceiver.stop(getContext(), nid);
        call.resolve();
    }

    /** Az értesítés engedélye; Android 13-tól kérni kell, előtte csak a beállításban tiltható. */
    @PluginMethod
    public void askNotify(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState(NOTIFY) != PermissionState.GRANTED) {
            requestPermissionForAlias(NOTIFY, call, "notifyResult");
        } else {
            notifyResult(call);
        }
    }

    @PermissionCallback
    private void notifyResult(PluginCall call) {
        resolveOk(call, getContext().getSystemService(NotificationManager.class).areNotificationsEnabled());
    }

    @PluginMethod
    public void exactOk(PluginCall call) {
        resolveOk(call, Build.VERSION.SDK_INT < 31 || getContext().getSystemService(AlarmManager.class).canScheduleExactAlarms());
    }

    @PluginMethod
    public void openExactSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31) openSettings(call, Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
        else call.resolve();
    }

    @PluginMethod
    public void fullScreenOk(PluginCall call) {
        resolveOk(call, Build.VERSION.SDK_INT < 34 || getContext().getSystemService(NotificationManager.class).canUseFullScreenIntent());
    }

    @PluginMethod
    public void openFullScreenSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 34) openSettings(call, Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
        else call.resolve();
    }

    private static void resolveOk(PluginCall call, boolean ok) {
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    /** Csak a beállításból visszatérve válaszol, hogy a hívó utána már a friss engedélyt lássa. */
    private void openSettings(PluginCall call, String action) {
        Intent i = new Intent(action, Uri.parse("package:" + getContext().getPackageName()));
        try { startActivityForResult(call, i, "settingsClosed"); } catch (Exception e) { call.resolve(); /* nincs ilyen beállítás */ }
    }

    @ActivityCallback
    private void settingsClosed(PluginCall call, ActivityResult result) {
        if (call != null) call.resolve();
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent != null && intent.getBooleanExtra(OPEN_TIMERS, false)) {
            intent.removeExtra(OPEN_TIMERS);
            // hidegindításkor ez még a JS-figyelő előtt fut: az esemény megvárja a figyelőt
            notifyListeners(OPEN_TIMERS, new JSObject(), true);
        }
    }
}
