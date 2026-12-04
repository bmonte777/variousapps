package pt.brunomonte.pulsar;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PulsarMediaPlugin.class); // media notification + background playback
        super.onCreate(savedInstanceState);
    }
}
