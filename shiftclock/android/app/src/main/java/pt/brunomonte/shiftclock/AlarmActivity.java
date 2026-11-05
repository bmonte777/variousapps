package pt.brunomonte.shiftclock;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Full-screen alarm shown over the lock screen. Dark and calm: it may be 3 am. */
public class AlarmActivity extends Activity {
    static final String CLOSE = "pt.brunomonte.shiftclock.CLOSE_ALARM";
    private int id;
    private String title;
    private String body;

    private final BroadcastReceiver closer = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            finish();
        }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) km.requestDismissKeyguard(this, null);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.parseColor("#08070C"));
        getWindow().setNavigationBarColor(Color.parseColor("#08070C"));

        Intent in = getIntent();
        id = in.getIntExtra("id", 0);
        title = in.getStringExtra("title");
        body = in.getStringExtra("body");

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#08070C"));
        int pad = dp(28);
        root.setPadding(pad, pad, pad, pad);

        TextView time = new TextView(this);
        time.setText(new SimpleDateFormat("HH:mm", Locale.UK).format(new Date()));
        time.setTextColor(Color.parseColor("#CDBFA6"));
        time.setTextSize(TypedValue.COMPLEX_UNIT_SP, 84);
        time.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        time.setGravity(Gravity.CENTER);
        root.addView(time);

        TextView t = new TextView(this);
        t.setText(title == null ? "Alarm" : title);
        t.setTextColor(Color.parseColor("#E6D9C0"));
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, dp(12), 0, dp(8));
        root.addView(t);

        TextView bd = new TextView(this);
        bd.setText(body == null ? "" : body);
        bd.setTextColor(Color.parseColor("#8E836F"));
        bd.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        bd.setGravity(Gravity.CENTER);
        root.addView(bd);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER);
        row.setPadding(0, dp(48), 0, 0);
        Button snooze = button("Snooze 5 min", "#18151F", "#CDBFA6");
        Button dismiss = button("Dismiss", "#A47B47", "#08070C");
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(72), 1f);
        lp.setMargins(dp(8), 0, dp(8), 0);
        row.addView(snooze, lp);
        row.addView(dismiss, new LinearLayout.LayoutParams(lp));
        root.addView(row, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        snooze.setOnClickListener(v -> {
            cancelNotification();
            AlarmActionReceiver.snooze(this, id, title, body);
            finish();
        });
        dismiss.setOnClickListener(v -> {
            cancelNotification();
            finish();
        });
        setContentView(root);
        IntentFilter f = new IntentFilter(CLOSE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(closer, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(closer, f);
    }

    private Button button(String text, String bg, String fg) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        b.setTextColor(Color.parseColor(fg));
        GradientDrawable d = new GradientDrawable();
        d.setColor(Color.parseColor(bg));
        d.setCornerRadius(dp(18));
        b.setBackground(d);
        return b;
    }

    private void cancelNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(id);
    }

    @Override
    public void onBackPressed() {
        // back = dismiss, so a fumbling hand never leaves it ringing forever
        cancelNotification();
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(closer);
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
