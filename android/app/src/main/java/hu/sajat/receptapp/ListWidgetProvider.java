package hu.sajat.receptapp;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/** Kezdőképernyő-widget: a lista tételszáma, az első négy név, és a Listára / Itthonra / Lista gomb. */
public class ListWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(c));
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, ListWidgetProvider.class))) m.updateAppWidget(id, views(c));
    }

    private static RemoteViews views(Context c) {
        JSONObject s = WidgetStore.readSummary(c);
        int count = s.optInt("count");
        JSONArray names = s.optJSONArray("names");
        StringBuilder preview = new StringBuilder();
        int shown = names == null ? 0 : Math.min(4, names.length());
        for (int i = 0; i < shown; i++) preview.append(i > 0 ? " · " : "").append(names.optString(i));
        if (count > shown && shown > 0) preview.append(" · +").append(count - shown);

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_list);
        v.setTextViewText(R.id.w_count, count == 0 ? "Üres a lista" : count + " tétel");
        v.setTextViewText(R.id.w_preview, preview.toString());
        v.setOnClickPendingIntent(R.id.w_add_list, quick(c, "lista", 1));
        v.setOnClickPendingIntent(R.id.w_add_home, quick(c, "itthon", 2));
        Intent open = new Intent(c, MainActivity.class).putExtra(WidgetPlugin.OPEN_LIST, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.w_open, PendingIntent.getActivity(c, 3, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }

    private static PendingIntent quick(Context c, String mode, int code) {
        Intent i = new Intent(c, QuickAddActivity.class).putExtra("mode", mode).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
