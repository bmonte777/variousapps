package pt.brunomonte.framegrab;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Invisible stop between a notification / Quick Settings tap and the capture: opening an
 * activity is what makes Android close the notification shade before the screen is grabbed.
 * It lives in its own task so Framegrab itself never comes to the front.
 */
public class TrampolineActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        long delay = getIntent().getLongExtra(CaptureService.EXTRA_DELAY, 650);
        boolean record = getIntent().getBooleanExtra(CaptureService.EXTRA_RECORD, false);
        CaptureService svc = CaptureService.running;
        if (svc != null && CaptureService.isRunning()) {
            // Same process: talk to the running service directly (no second foreground start).
            if (!record) svc.requestCapture(delay);
            else if (svc.recPhase() == CaptureService.REC_IDLE) svc.startRecording(null);
            else svc.stopRecording();
        } else {
            startActivity(new Intent(this, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    .putExtra("action", "start"));
        }
        finish();
        overridePendingTransition(0, 0);
    }
}
