package hu.sajat.receptapp;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * A widget és az app közös, kicsi tárja: az app által írt összefoglaló (summary) és a widget ablakából felvett tételek
 * várósora (queue). Az adatbázist csak az app írja; ide minden hozzáférés egy zárral és commit()-tal megy.
 */
final class WidgetStore {
    private WidgetStore() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("recept_widget", Context.MODE_PRIVATE);
    }

    static synchronized JSONObject readSummary(Context c) {
        try {
            return new JSONObject(prefs(c).getString("summary", "{\"count\":0,\"names\":[]}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    /** a szókincs nevei, ahogy az app legutóbb átadta */
    static List<String> words(Context c) {
        List<String> out = new ArrayList<>();
        JSONArray a = readSummary(c).optJSONArray("words");
        for (int i = 0; a != null && i < a.length(); i++) out.add(a.optString(i));
        return out;
    }

    static synchronized void writeSummary(Context c, JSONObject s) {
        prefs(c).edit().putString("summary", s.toString()).commit();
    }

    static synchronized JSONArray peekQueue(Context c) {
        try {
            return new JSONArray(prefs(c).getString("queue", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** az első n elem törlése (az app már feldolgozta) */
    static synchronized void ackQueue(Context c, int n) {
        JSONArray q = peekQueue(c), rest = new JSONArray();
        for (int i = Math.max(0, n); i < q.length(); i++) rest.put(q.opt(i));
        prefs(c).edit().putString("queue", rest.toString()).commit();
    }

    /** Hozzáfűzi a tételt; listás tételnél az összefoglalót is frissíti. Igaz, ha a név már a listán volt. */
    static synchronized boolean appendQueue(Context c, JSONObject item) {
        JSONArray q = peekQueue(c);
        q.put(item);
        JSONObject s = readSummary(c);
        boolean had = false;
        if ("lista".equals(item.optString("mode"))) {
            String name = item.optString("name").trim();
            JSONArray names = s.optJSONArray("names");
            if (names == null) names = new JSONArray();
            for (int i = 0; i < names.length(); i++) if (names.optString(i).equalsIgnoreCase(name)) had = true;
            if (!had) {
                JSONArray next = new JSONArray();
                next.put(Character.toUpperCase(name.charAt(0)) + name.substring(1));
                for (int i = 0; i < names.length(); i++) next.put(names.opt(i));
                try {
                    s.put("names", next);
                    s.put("count", s.optInt("count") + 1);
                } catch (JSONException e) {
                    // marad a régi összefoglaló
                }
            }
        }
        prefs(c).edit().putString("queue", q.toString()).putString("summary", s.toString()).commit();
        return had;
    }
}
