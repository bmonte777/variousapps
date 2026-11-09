package pt.brunomonte.framegrab;

import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** Quick Settings tile: tap to start recording the screen (after the countdown), tap again to stop. */
public class RecordTileService extends TileService {

    @Override
    public void onStartListening() {
        super.onStartListening();
        Tile t = getQsTile();
        if (t == null) return;
        CaptureService svc = CaptureService.running;
        boolean on = CaptureService.isRunning();
        int phase = svc == null ? CaptureService.REC_IDLE : svc.recPhase();
        boolean recording = phase != CaptureService.REC_IDLE;
        t.setState(recording ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel(recording ? "Stop recording" : "Record screen");
        if (Build.VERSION.SDK_INT >= 29) t.setSubtitle(recording ? "Recording" : on ? "Tap to start" : "Tap to turn on");
        t.updateTile();
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    @Override
    public void onClick() {
        super.onClick();
        Intent i;
        if (CaptureService.isRunning()) {
            i = new Intent(this, TrampolineActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
                    .putExtra(CaptureService.EXTRA_RECORD, true);
        } else {
            i = new Intent(this, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    .putExtra("action", "start");
        }
        if (Build.VERSION.SDK_INT >= 34) {
            PendingIntent pi = PendingIntent.getActivity(this, 12, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            startActivityAndCollapse(pi);
        } else {
            //noinspection deprecation
            startActivityAndCollapse(i);
        }
    }
}
