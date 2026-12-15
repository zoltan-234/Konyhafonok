package hu.sajat.receptapp;

import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

/** Az app oldala: összefoglaló a widgetnek, a várósor átvétele, a widget „Lista” gombja. */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {
    static final String OPEN_LIST = "openList";

    @PluginMethod
    public void setSummary(PluginCall call) {
        try {
            WidgetStore.writeSummary(getContext(), new JSONObject(call.getData().toString()));
            ListWidgetProvider.refresh(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject("rossz összefoglaló");
        }
    }

    @PluginMethod
    public void peekQueue(PluginCall call) {
        try {
            JSObject ret = new JSObject();
            ret.put("items", new JSArray(WidgetStore.peekQueue(getContext()).toString()));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("rossz várósor");
        }
    }

    @PluginMethod
    public void ackQueue(PluginCall call) {
        WidgetStore.ackQueue(getContext(), call.getInt("n", 0));
        ListWidgetProvider.refresh(getContext());
        call.resolve();
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent != null && intent.getBooleanExtra(OPEN_LIST, false)) {
            intent.removeExtra(OPEN_LIST);
            // hidegindításkor ez még a JS-figyelő előtt fut: az esemény megvárja a figyelőt
            notifyListeners(OPEN_LIST, new JSObject(), true);
        }
    }
}
