package pt.brunomonte.hangar;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HangarNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
