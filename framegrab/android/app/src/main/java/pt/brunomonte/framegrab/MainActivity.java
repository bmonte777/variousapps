package pt.brunomonte.framegrab;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FramegrabPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
