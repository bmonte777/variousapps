package pt.brunomonte.shiftclock;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Puts the planned alarms back after a restart, an app update or a clock change. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        AlarmScheduler.restore(ctx);
    }
}
