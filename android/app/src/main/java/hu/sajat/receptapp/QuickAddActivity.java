package hu.sajat.receptapp;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * A widget Listára / Itthonra gombjának kis ablaka. Az app nélkül fut: a tételt a várósorba teszi,
 * az app a következő megnyitáskor veszi fel (összeadás, részleg ott történik).
 */
public class QuickAddActivity extends Activity {
    private static final int GREEN = 0xFF1B3A2D, INK = 0xFF142922, MUTED = 0xFF5E6B64, LINE = 0xFFE7E1D3, ERR = 0xFFB3261E, OK = 0xFF2E6B47;
    private static final String NONE = "nincs mennyiség";
    private static final String[] QTYS = {"1 db", "2 dl", "4 dl", "1 l", NONE, "más…"};
    private static final String[] PLACES = {"Hűtő", "Fagyasztó", "Kamra", "Polc", "Szekrény", "Italok"};

    private boolean home;
    private String qty = QTYS[0], place = PLACES[0];
    private EditText name, own;
    private TextView note;
    private List<String> words;
    private LinearLayout hints;
    /** hozzáadás után a következő név gépeléséig nem ad hozzá újra (dupla koppintás ellen) */
    private boolean sent;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        home = "itthon".equals(getIntent().getStringExtra("mode"));

        LinearLayout root = column();
        int p = dp(20);
        root.setPadding(p, p, p, dp(14));

        TextView title = text(home ? "Hozzáadás itthonra" : "Hozzáadás a bevásárlólistához", 19, INK);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        TextView close = text("✕", 20, INK);
        close.setGravity(Gravity.CENTER);
        close.setContentDescription("Bezárás");
        close.setOnClickListener(v -> finish());
        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.addView(title, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        head.addView(close, new LinearLayout.LayoutParams(dp(44), dp(44)));
        root.addView(head);

        root.addView(label("Tétel neve"));
        name = field("pl. tejföl");
        name.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        name.setImeOptions(EditorInfo.IME_ACTION_DONE);
        name.setOnEditorActionListener((v, id, e) -> { add(); return true; });
        // új név gépelésekor eltűnik az előző üzenet, és újra lehet hozzáadni
        name.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence c, int a, int b, int d) {}
            public void onTextChanged(CharSequence c, int a, int b, int d) {}
            public void afterTextChanged(Editable e) {
                suggest(e.toString());
                if (e.length() == 0) return;
                sent = false;
                note.setVisibility(View.GONE);
            }
        });
        root.addView(name);
        words = WidgetStore.words(this);
        hints = column();
        root.addView(hints);

        root.addView(label("Mennyiség"));
        own = field("pl. 25 dkg");
        own.setVisibility(View.GONE);
        root.addView(chips(QTYS, v -> {
            qty = v;
            own.setVisibility("más…".equals(v) ? View.VISIBLE : View.GONE);
            if (own.getVisibility() == View.VISIBLE) keyboard(own);
        }));
        own.setHint("Saját mennyiség, pl. 25 dkg");
        root.addView(own);

        if (home) {
            root.addView(label("Hova kerüljön?"));
            root.addView(chips(PLACES, v -> place = v));
        }

        note = text("", 14, ERR);
        note.setVisibility(View.GONE);
        note.setPadding(0, dp(10), 0, 0);
        root.addView(note);

        LinearLayout buttons = new LinearLayout(this);
        buttons.setGravity(Gravity.END);
        buttons.setPadding(0, dp(16), 0, 0);
        buttons.addView(button("Hozzáadás", true, v -> add()));
        root.addView(buttons);

        // nyitott billentyűzetnél kevés a hely: görgessen, ne nyomja össze a választókat
        ScrollView scroll = new ScrollView(this);
        scroll.addView(root);
        setContentView(scroll);
        setFinishOnTouchOutside(true);
        keyboard(name);
    }

    /** a név alatt legfeljebb 3 javaslat; koppintásra kitölti a nevet */
    private void suggest(String typed) {
        hints.removeAllViews();
        for (String w : WordSuggest.suggest(words, typed, 3)) {
            TextView t = text(w, 16, INK);
            t.setGravity(Gravity.CENTER_VERTICAL);
            t.setMinHeight(dp(44));
            t.setPadding(dp(14), 0, dp(14), 0);
            t.setBackground(box(0xFFE6EEE8, 0xFFE6EEE8, 12));
            t.setOnClickListener(v -> {
                name.setText(w);
                name.setSelection(w.length());
                // a kész név után („Krumpli”) ne ajánlja tovább a „Krumplipüré”-t
                hints.removeAllViews();
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.topMargin = dp(4);
            hints.addView(t, lp);
        }
    }

    /** a mező kapja a fókuszt, és jöjjön fel a billentyűzet (a stateVisible magában nem mindig elég) */
    private void keyboard(EditText e) {
        e.requestFocus();
        e.post(() -> ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(e, InputMethodManager.SHOW_IMPLICIT));
    }

    private void add() {
        if (sent) return;
        String n = name.getText().toString().trim();
        String q = "más…".equals(qty) ? own.getText().toString().trim() : qty;
        if (n.isEmpty()) { fail("Írd be, miről van szó"); return; }
        boolean none = NONE.equals(q);
        if (!none && !q.matches(".*\\d.*")) { fail("Írd be a mennyiséget, pl. 25 dkg"); return; }
        sent = true;
        JSONObject item = new JSONObject();
        try {
            item.put("mode", home ? "itthon" : "lista").put("name", n).put("qty", none ? "van" : q);
            if (home) item.put("place", place);
        } catch (JSONException e) {
            return;
        }
        boolean had = WidgetStore.appendQueue(this, item);
        ListWidgetProvider.refresh(this);
        String nice = Character.toUpperCase(n.charAt(0)) + n.substring(1);
        String amount = none ? "" : " (" + q + ")";
        String msg = home ? nice + amount + " bekerült ide: " + place
            : had ? nice + " már a listán volt" + (none ? "" : ", " + q + " hozzáadva")
            : nice + amount + " felkerült a listára";
        // az ablak nyitva marad: jöhet a következő tétel
        show(msg, OK);
        name.setText("");
        own.setText("");
        keyboard(name);
    }

    private void fail(String msg) {
        show(msg, ERR);
    }

    private void show(String msg, int color) {
        note.setText(msg);
        note.setTextColor(color);
        note.setVisibility(View.VISIBLE);
    }

    // --- kis építőelemek ---

    private interface Pick { void on(String v); }

    private LinearLayout column() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    private TextView text(String s, int sp, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        return t;
    }

    private TextView label(String s) {
        TextView t = text(s, 13, MUTED);
        t.setPadding(0, dp(14), 0, dp(6));
        return t;
    }

    private EditText field(String hint) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setSingleLine(true);
        e.setTextColor(INK);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        e.setMinHeight(dp(48));
        e.setPadding(dp(14), 0, dp(14), 0);
        e.setBackground(box(Color.WHITE, LINE, 14));
        return e;
    }

    /** egy sor választó (több sorba tördelve), az első kiválasztva */
    private View chips(String[] values, Pick pick) {
        LinearLayout rows = column();
        TextView[] all = new TextView[values.length];
        LinearLayout row = null;
        for (int i = 0; i < values.length; i++) {
            if (i % 3 == 0) {
                row = new LinearLayout(this);
                row.setBaselineAligned(false); // különben a szöveg alapvonala szerint elcsúsznak a gombok
                row.setPadding(0, i == 0 ? 0 : dp(8), 0, 0);
                rows.addView(row);
            }
            TextView c = text(values[i], 15, INK);
            c.setGravity(Gravity.CENTER);
            c.setMinHeight(dp(44));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1);
            if (i % 3 != 0) lp.setMarginStart(dp(8));
            final String v = values[i];
            final int idx = i;
            c.setOnClickListener(x -> {
                for (int j = 0; j < all.length; j++) style(all[j], j == idx);
                pick.on(v);
            });
            all[i] = c;
            style(c, i == 0);
            row.addView(c, lp);
        }
        // a csonka utolsó sor is a rácsba igazodjon
        for (int k = values.length % 3; k != 0 && k < 3; k++) {
            View gap = new View(this);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, 1, 1);
            lp.setMarginStart(dp(8));
            row.addView(gap, lp);
        }
        return rows;
    }

    private void style(TextView c, boolean on) {
        c.setBackground(box(on ? GREEN : Color.WHITE, on ? GREEN : LINE, 12));
        c.setTextColor(on ? Color.WHITE : INK);
        c.setSelected(on);
    }

    private TextView button(String s, boolean main, View.OnClickListener on) {
        TextView b = text(s, 15, main ? Color.WHITE : GREEN);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(44));
        b.setPadding(dp(18), 0, dp(18), 0);
        if (main) b.setBackground(box(GREEN, GREEN, 14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMarginStart(dp(8));
        b.setLayoutParams(lp);
        b.setOnClickListener(on);
        return b;
    }

    private GradientDrawable box(int fill, int stroke, int radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setStroke(dp(1), stroke);
        g.setCornerRadius(dp(radius));
        return g;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
