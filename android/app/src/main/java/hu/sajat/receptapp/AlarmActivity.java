package hu.sajat.receptapp;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Zárolt képernyőn is feljövő lap a lejárt időzítőhöz, nagy Leállítás gombbal. */
public class AlarmActivity extends Activity {
    private final Handler h = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (android.os.Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        int nid = getIntent().getIntExtra("nid", 0);
        String title = getIntent().getStringExtra("title");

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(0xFF1B3A2D);
        int pad = dp(32);
        root.setPadding(pad, pad, pad, pad);

        TextView t = new TextView(this);
        t.setText(title != null ? title : "Lejárt az időzítő");
        t.setTextColor(0xFFFAF7F0);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 34);
        t.setGravity(Gravity.CENTER);
        root.addView(t);

        Button stop = new Button(this);
        stop.setText("Leállítás");
        stop.setAllCaps(false);
        stop.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        stop.setTextColor(0xFF1B3A2D);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFFFAF7F0);
        bg.setCornerRadius(dp(18));
        stop.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(64));
        lp.topMargin = dp(48);
        stop.setOnClickListener(v -> { AlarmReceiver.stop(this, nid); finish(); });
        root.addView(stop, lp);

        setContentView(root);
        h.postDelayed(this::finish, AlarmReceiver.RING_MS);
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
