package pt.brunomonte.recomphub;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShiftAlarmPlugin.class); // the Shifts module's alarms (ported from ShiftClock)
        registerPlugin(TrackerPlugin.class); // Recomp › Track: GPS walks and bike rides
        super.onCreate(savedInstanceState);
    }
}
