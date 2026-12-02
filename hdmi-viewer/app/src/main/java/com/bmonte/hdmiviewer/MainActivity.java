package com.bmonte.hdmiviewer;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.usb.UsbDevice;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.herohan.uvcapp.CameraException;
import com.herohan.uvcapp.CameraHelper;
import com.herohan.uvcapp.CameraPreviewConfig;
import com.herohan.uvcapp.ICameraHelper;
import com.serenegiant.opengl.renderer.MirrorMode;
import com.serenegiant.usb.Size;
import com.serenegiant.usb.UVCCamera;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Full-screen viewer for an HDMI signal (e.g. DJI RC Pro 2 HDMI out) arriving through
 * a USB "HDMI capture" dongle, which the tablet sees as a USB Video Class camera.
 */
public class MainActivity extends Activity {

    // ---- Settings keys ----
    private static final String PREFS = "hdmi_viewer";
    private static final String K_SCALE = "scale";
    private static final String K_NIGHT = "night";
    private static final String K_ROT180 = "rot180";
    private static final String K_MIRROR = "mirror";
    private static final String K_FORMAT = "format";   // "" = auto
    private static final String K_SEEN_HELP = "seen_help";

    private static final int SCALE_FIT = 0, SCALE_FILL = 1, SCALE_STRETCH = 2;
    private static final String[] SCALE_NAMES = {"Fit", "Fill", "Stretch"};

    private static final int REQ_CAMERA = 41;
    private static final long CONTROLS_HIDE_MS = 4000;

    private static final int ACCENT = Color.rgb(0xFF, 0x7A, 0x1A);

    private final Handler ui = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;

    private ICameraHelper camera;
    private boolean cameraOpen = false;
    private boolean surfaceAdded = false;
    private UsbDevice currentDevice;
    private int videoW = 1920, videoH = 1080;

    // ---- State ----
    private int scaleMode;
    private boolean night;
    private boolean rot180;
    private boolean mirror;
    private boolean locked = false;
    private boolean controlsVisible = false;

    // ---- Views ----
    private FrameLayout root;
    private FrameLayout videoBox;
    private SurfaceView surfaceView;
    private LinearLayout waitPanel;
    private TextView waitTitle, waitStatus, waitHelp, waitRetryBtn, waitThemeBtn, waitHelpBtn;
    private LinearLayout topBar;
    private TextView titleText, modeChip;
    private TextView btnScale, btnFormat, btnRotate, btnMirror, btnLock, btnTheme, btnHelp;
    private TextView lockBadge;

    private final Runnable hideControls = () -> setControlsVisible(false);
    private final Runnable hideLockBadge = () -> lockBadge.setVisibility(View.GONE);
    private final Runnable unlockRunnable = this::unlock;

    // =====================================================================
    // Lifecycle
    // =====================================================================

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        scaleMode = prefs.getInt(K_SCALE, SCALE_FIT);
        night = prefs.getBoolean(K_NIGHT, true);
        rot180 = prefs.getBoolean(K_ROT180, false);
        mirror = prefs.getBoolean(K_MIRROR, false);

        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }

        buildUi();
        setContentView(root);
        applyTheme();
        showWaiting("Plug in the HDMI capture dongle", false);
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (hasCameraPermission()) {
            initCamera();
        } else {
            showWaiting("Allow camera access when asked — Android needs it to open USB video devices.", true);
            requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        goImmersive();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) goImmersive();
    }

    @Override
    protected void onStop() {
        super.onStop();
        releaseCamera();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA) {
            if (hasCameraPermission()) {
                initCamera();
            } else {
                showWaiting("Camera access was refused. Tap Retry and choose Allow — without it Android blocks USB video.", true);
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (locked) {
            flashLockBadge();
            return;
        }
        super.onBackPressed();
    }

    private boolean hasCameraPermission() {
        return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    // =====================================================================
    // Camera (UVC) handling
    // =====================================================================

    private void initCamera() {
        if (camera != null) return;
        try {
            camera = new CameraHelper();
            camera.setStateCallback(stateCallback);
        } catch (Throwable t) {
            camera = null;
            showWaiting("Could not start the USB video driver: " + t.getMessage(), true);
            return;
        }
        // If a dongle is already plugged in, the driver reports it through onAttach.
        ui.postDelayed(() -> {
            if (camera != null && !cameraOpen && currentDevice == null) {
                List<UsbDevice> list = camera.getDeviceList();
                if (list == null || list.isEmpty()) {
                    showWaiting("No capture dongle detected yet. Plug it into the tablet's USB-C port.", false);
                }
            }
        }, 1500);
    }

    private void releaseCamera() {
        if (camera != null) {
            try {
                if (surfaceAdded && surfaceView != null) {
                    camera.removeSurface(surfaceView.getHolder().getSurface());
                }
                camera.release();
            } catch (Throwable ignored) {
            }
        }
        camera = null;
        cameraOpen = false;
        surfaceAdded = false;
        currentDevice = null;
    }

    private void retryConnect() {
        if (!hasCameraPermission()) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
            return;
        }
        if (camera == null) {
            initCamera();
            return;
        }
        List<UsbDevice> list = camera.getDeviceList();
        if (list != null && !list.isEmpty()) {
            showWaiting("Connecting to " + deviceName(list.get(0)) + "…", false);
            currentDevice = list.get(0);
            camera.selectDevice(list.get(0));
        } else {
            // Restart the driver in case it missed the plug-in event.
            releaseCamera();
            initCamera();
            showWaiting("No capture dongle detected. Check the cable is fully inserted.", true);
        }
    }

    private final ICameraHelper.StateCallback stateCallback = new ICameraHelper.StateCallback() {
        @Override
        public void onAttach(UsbDevice device) {
            if (camera == null) return;
            currentDevice = device;
            showWaiting("Found " + deviceName(device) + " — asking for USB permission…", false);
            camera.selectDevice(device); // shows the Android USB permission dialog if needed
        }

        @Override
        public void onDeviceOpen(UsbDevice device, boolean isFirstOpen) {
            if (camera == null) return;
            showWaiting("Opening video stream…", false);
            camera.openCamera();
        }

        @Override
        public void onCameraOpen(UsbDevice device) {
            if (camera == null) return;
            cameraOpen = true;

            Size target = chooseSize(camera.getSupportedSizeList());
            Size current = camera.getPreviewSize();
            if (target != null && !sameMode(target, current)) {
                camera.setPreviewSize(target);
            }
            applyPreviewConfig();
            camera.startPreview();

            Size active = target != null ? target : current;
            if (active != null) {
                videoW = active.width;
                videoH = active.height;
                modeChip.setText(describe(active));
            } else {
                modeChip.setText("Live");
            }
            attachSurfaceIfReady();
            layoutVideo();
            hideWaiting();
            setControlsVisible(true);
            if (!prefs.getBoolean(K_SEEN_HELP, false)) {
                prefs.edit().putBoolean(K_SEEN_HELP, true).apply();
                toast("Tap the screen to show or hide the controls");
            }
        }

        @Override
        public void onCameraClose(UsbDevice device) {
            cameraOpen = false;
            if (camera != null && surfaceAdded) {
                try {
                    camera.removeSurface(surfaceView.getHolder().getSurface());
                } catch (Throwable ignored) {
                }
            }
            surfaceAdded = false;
        }

        @Override
        public void onDeviceClose(UsbDevice device) {
        }

        @Override
        public void onDetach(UsbDevice device) {
            cameraOpen = false;
            surfaceAdded = false;
            currentDevice = null;
            if (locked) unlock();
            showWaiting("Capture dongle unplugged. Plug it back in to continue.", false);
        }

        @Override
        public void onCancel(UsbDevice device) {
            showWaiting("USB access was not allowed. Tap Retry, then tick “Always open” and press OK.", true);
        }

        @Override
        public void onError(UsbDevice device, CameraException e) {
            cameraOpen = false;
            boolean busy = e != null && e.getCode() == CameraException.CAMERA_OPEN_ERROR_BUSY;
            showWaiting(busy
                    ? "The dongle is busy (another app may be using it). Close other camera apps, unplug and re-plug it."
                    : "The video stream failed to start. Unplug the dongle, plug it back in, then tap Retry.", true);
        }
    };

    private void attachSurfaceIfReady() {
        if (camera == null || !cameraOpen || surfaceAdded) return;
        SurfaceHolder h = surfaceView.getHolder();
        if (h.getSurface() != null && h.getSurface().isValid()) {
            camera.addSurface(h.getSurface(), false);
            surfaceAdded = true;
        }
    }

    private void applyPreviewConfig() {
        if (camera == null) return;
        try {
            CameraPreviewConfig cfg = camera.getPreviewConfig();
            if (cfg == null) return;
            cfg.setRotation(rot180 ? 180 : 0);
            cfg.setMirror(mirror ? MirrorMode.MIRROR_HORIZONTAL : MirrorMode.MIRROR_NORMAL);
            camera.setPreviewConfig(cfg);
        } catch (Throwable ignored) {
        }
    }

    // ---- Resolution / format selection ----

    /** All selectable modes, one entry per resolution × format × frame rate, best first. */
    private static List<Size> expandModes(List<Size> sizes) {
        List<Size> out = new ArrayList<>();
        if (sizes == null) return out;
        for (Size s : sizes) {
            List<Integer> rates = new ArrayList<>();
            if (s.fpsList != null) rates.addAll(s.fpsList);
            if (s.fps > 0 && !rates.contains(s.fps)) rates.add(s.fps);
            if (rates.isEmpty()) rates.add(30);
            for (Integer r : rates) {
                if (r == null || r <= 0) continue;
                Size c = s.clone();
                c.fps = r;
                boolean dup = false;
                for (Size o : out) {
                    if (sameMode(o, c)) {
                        dup = true;
                        break;
                    }
                }
                if (!dup) out.add(c);
            }
        }
        Collections.sort(out, (a, b) -> {
            int pa = a.width * a.height, pb = b.width * b.height;
            if (pa != pb) return Integer.compare(pb, pa);
            boolean ma = a.type == UVCCamera.UVC_VS_FRAME_MJPEG, mb = b.type == UVCCamera.UVC_VS_FRAME_MJPEG;
            if (ma != mb) return ma ? -1 : 1;
            return Integer.compare(b.fps, a.fps);
        });
        return out;
    }

    private Size chooseSize(List<Size> sizes) {
        List<Size> modes = expandModes(sizes);
        if (modes.isEmpty()) return null;

        String saved = prefs.getString(K_FORMAT, "");
        if (!saved.isEmpty()) {
            for (Size m : modes) if (key(m).equals(saved)) return m;
        }
        return autoMode(modes);
    }

    /**
     * Auto: 1920×1080 MJPEG at the highest rate up to 60 fps (smooth and light on USB bandwidth).
     * Falls back to the closest 16:9 HD mode, then to the best mode available.
     */
    private static Size autoMode(List<Size> modes) {
        Size best = null;
        int[][] prefs = {{1920, 1080}, {1280, 720}};
        for (int[] p : prefs) {
            for (int pass = 0; pass < 2 && best == null; pass++) {
                for (Size m : modes) {
                    if (m.width != p[0] || m.height != p[1] || m.fps > 60) continue;
                    if (pass == 0 && m.type != UVCCamera.UVC_VS_FRAME_MJPEG) continue;
                    if (best == null || m.fps > best.fps) best = m;
                }
            }
            if (best != null) return best;
        }
        for (Size m : modes) {
            if (m.type == UVCCamera.UVC_VS_FRAME_MJPEG && m.fps <= 60) return m;
        }
        return modes.get(0);
    }

    private static boolean sameMode(Size a, Size b) {
        return a != null && b != null && a.width == b.width && a.height == b.height
                && a.type == b.type && a.fps == b.fps;
    }

    private static String key(Size s) {
        return s.width + "x" + s.height + ":" + s.type + ":" + s.fps;
    }

    private static String typeName(int type) {
        if (type == UVCCamera.UVC_VS_FRAME_MJPEG) return "MJPEG";
        if (type == UVCCamera.UVC_VS_FRAME_UNCOMPRESSED) return "YUY2";
        if (type == 0x11 || type == 0x13) return "H.264";
        return "Fmt " + type;
    }

    private static String describe(Size s) {
        String res = s.height >= 2160 ? "4K" : s.height + "p";
        return String.format(Locale.US, "%s%d · %d×%d · %s", res, s.fps, s.width, s.height, typeName(s.type));
    }

    private void showFormatDialog() {
        if (camera == null || !cameraOpen) {
            toast("Connect the capture dongle first");
            return;
        }
        final List<Size> modes = expandModes(camera.getSupportedSizeList());
        if (modes.isEmpty()) {
            toast("The dongle did not report any video modes");
            return;
        }
        final Size auto = autoMode(modes);
        String saved = prefs.getString(K_FORMAT, "");
        String[] labels = new String[modes.size() + 1];
        labels[0] = "Auto (" + describe(auto) + ")";
        int checked = 0;
        for (int i = 0; i < modes.size(); i++) {
            labels[i + 1] = describe(modes.get(i));
            if (!saved.isEmpty() && key(modes.get(i)).equals(saved)) checked = i + 1;
        }
        new AlertDialog.Builder(this, night ? AlertDialog.THEME_DEVICE_DEFAULT_DARK : AlertDialog.THEME_DEVICE_DEFAULT_LIGHT)
                .setTitle("Video mode from the dongle")
                .setSingleChoiceItems(labels, checked, (d, which) -> {
                    d.dismiss();
                    Size chosen = which == 0 ? auto : modes.get(which - 1);
                    prefs.edit().putString(K_FORMAT, which == 0 ? "" : key(chosen)).apply();
                    switchMode(chosen);
                })
                .setNegativeButton("Cancel", null)
                .setOnDismissListener(d -> goImmersive())
                .show();
    }

    private void switchMode(Size s) {
        if (camera == null || !cameraOpen) return;
        if (sameMode(s, camera.getPreviewSize())) return;
        camera.stopPreview();
        camera.setPreviewSize(s);
        camera.startPreview();
        videoW = s.width;
        videoH = s.height;
        modeChip.setText(describe(s));
        layoutVideo();
    }

    // =====================================================================
    // UI construction (no XML layouts — everything is built here)
    // =====================================================================

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private void buildUi() {
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        // --- Video ---
        videoBox = new FrameLayout(this);
        videoBox.setBackgroundColor(Color.BLACK);
        surfaceView = new SurfaceView(this);
        videoBox.addView(surfaceView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        root.addView(videoBox, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        surfaceView.getHolder().addCallback(new SurfaceHolder.Callback() {
            @Override
            public void surfaceCreated(SurfaceHolder holder) {
                surfaceAdded = false;
                attachSurfaceIfReady();
            }

            @Override
            public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) {
            }

            @Override
            public void surfaceDestroyed(SurfaceHolder holder) {
                if (camera != null && surfaceAdded) {
                    try {
                        camera.removeSurface(holder.getSurface());
                    } catch (Throwable ignored) {
                    }
                }
                surfaceAdded = false;
            }
        });
        videoBox.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            if (r - l != or - ol || b - t != ob - ot) v.post(this::layoutVideo);
        });

        // Tap anywhere on the picture: toggle controls (or nudge the lock badge when locked)
        videoBox.setOnClickListener(v -> {
            if (locked) {
                flashLockBadge();
            } else {
                setControlsVisible(!controlsVisible);
            }
        });

        // --- Top control bar ---
        topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setPadding(dp(16), dp(8), dp(8), dp(8));

        titleText = new TextView(this);
        titleText.setText("HDMI Viewer");
        titleText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        titleText.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        topBar.addView(titleText);

        modeChip = new TextView(this);
        modeChip.setText("—");
        modeChip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        modeChip.setPadding(dp(10), dp(4), dp(10), dp(4));
        LinearLayout.LayoutParams chipLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        chipLp.leftMargin = dp(12);
        chipLp.rightMargin = dp(12);
        topBar.addView(modeChip, chipLp);

        View spacer = new View(this);
        topBar.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        btnScale = pill("", v -> cycleScale());
        btnFormat = pill("Video mode", v -> showFormatDialog());
        btnRotate = pill("Rotate 180°", v -> toggleRotate());
        btnMirror = pill("Mirror", v -> toggleMirror());
        btnLock = pill("Lock", v -> lock());
        btnTheme = pill("", v -> toggleTheme());
        btnHelp = pill("Help", v -> showHelpDialog());
        for (TextView b : new TextView[]{btnScale, btnFormat, btnRotate, btnMirror, btnLock, btnTheme, btnHelp}) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.leftMargin = dp(6);
            buttons.addView(b, lp);
        }
        HorizontalScrollView scroller = new HorizontalScrollView(this);
        scroller.setHorizontalScrollBarEnabled(false);
        scroller.addView(buttons);
        topBar.addView(scroller, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        FrameLayout.LayoutParams barLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP);
        barLp.setMargins(dp(16), dp(16), dp(16), 0);
        root.addView(topBar, barLp);
        topBar.setVisibility(View.GONE);
        // Keep the bar up while the user is interacting with it
        topBar.setOnTouchListener((v, e) -> {
            scheduleHide();
            return false;
        });

        // --- Lock badge (bottom-right). Hold to unlock, so spectators can't change anything. ---
        lockBadge = new TextView(this);
        lockBadge.setText("Locked · hold here 1.5 s to unlock");
        lockBadge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        lockBadge.setPadding(dp(16), dp(12), dp(16), dp(12));
        FrameLayout.LayoutParams lockLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.END);
        lockLp.setMargins(0, 0, dp(20), dp(20));
        root.addView(lockBadge, lockLp);
        lockBadge.setVisibility(View.GONE);
        lockBadge.setOnTouchListener((v, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    ui.removeCallbacks(hideLockBadge);
                    lockBadge.setText("Keep holding…");
                    ui.postDelayed(unlockRunnable, 1500);
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    ui.removeCallbacks(unlockRunnable);
                    if (locked) {
                        lockBadge.setText("Locked · hold here 1.5 s to unlock");
                        ui.postDelayed(hideLockBadge, 2500);
                    }
                    return true;
            }
            return true;
        });

        // --- Waiting / status panel (centre) ---
        waitPanel = new LinearLayout(this);
        waitPanel.setOrientation(LinearLayout.VERTICAL);
        waitPanel.setPadding(dp(28), dp(24), dp(28), dp(24));

        waitTitle = new TextView(this);
        waitTitle.setText("Waiting for HDMI signal");
        waitTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        waitTitle.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        waitPanel.addView(waitTitle);

        waitStatus = new TextView(this);
        waitStatus.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        waitStatus.setPadding(0, dp(8), 0, dp(14));
        waitPanel.addView(waitStatus);

        waitHelp = new TextView(this);
        waitHelp.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        waitHelp.setLineSpacing(dp(3), 1f);
        waitHelp.setText(SETUP_STEPS);
        waitPanel.addView(waitHelp);

        LinearLayout waitButtons = new LinearLayout(this);
        waitButtons.setOrientation(LinearLayout.HORIZONTAL);
        waitButtons.setPadding(0, dp(18), 0, 0);
        waitRetryBtn = pill("Retry", v -> retryConnect());
        waitHelpBtn = pill("What do I need?", v -> showHelpDialog());
        waitThemeBtn = pill("", v -> toggleTheme());
        waitButtons.addView(waitRetryBtn);
        for (TextView b : new TextView[]{waitHelpBtn, waitThemeBtn}) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.leftMargin = dp(8);
            waitButtons.addView(b, lp);
        }
        waitPanel.addView(waitButtons);

        ScrollView waitScroll = new ScrollView(this);
        waitScroll.addView(waitPanel);
        FrameLayout.LayoutParams waitLp = new FrameLayout.LayoutParams(
                dp(560), ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        waitLp.setMargins(dp(24), dp(24), dp(24), dp(24));
        root.addView(waitScroll, waitLp);
        waitPanel.setTag(waitScroll);
    }

    private static final String SETUP_STEPS =
            "1.  Plug the HDMI capture dongle into the tablet's USB-C port.\n" +
            "2.  Connect the HDMI cable from the RC Pro 2's HDMI port to the dongle.\n" +
            "3.  On the RC Pro 2, in DJI Fly › Settings › Transmission, turn HDMI output on " +
            "(choose clean live view, or with flight info).\n" +
            "4.  Tap Allow when Android asks about the camera and the USB device " +
            "(tick “Always open” so it starts by itself next time).";

    private void showHelpDialog() {
        String msg =
                "Android tablets have no HDMI input, so an HDMI-to-USB-C cable on its own cannot bring video in — " +
                "those cables only send video OUT of a phone or laptop.\n\n" +
                "You need a small “HDMI to USB-C video capture” dongle (also sold as a UVC capture card). " +
                "It turns the HDMI picture into a USB camera signal that this app shows full-screen.\n\n" +
                "What to look for:\n" +
                "•  HDMI input, USB-C plug (or USB-A plus a USB-C adapter)\n" +
                "•  “UVC” / “driver-free”, works with Android\n" +
                "•  1080p 60 fps output (MS2130 chip is a good sign; MS2109 cards top out at 1080p30)\n\n" +
                "Wiring:  RC Pro 2 HDMI port → HDMI cable → capture dongle → tablet USB-C\n\n" +
                "Tips:\n" +
                "•  Leave Video mode on Auto (1080p, up to 60 fps).\n" +
                "•  Use Lock before handing the tablet to others — then only a 1.5 s hold on the badge unlocks it.\n" +
                "•  The RC Pro 2 HDMI output is video only, no sound.";
        new AlertDialog.Builder(this, night ? AlertDialog.THEME_DEVICE_DEFAULT_DARK : AlertDialog.THEME_DEVICE_DEFAULT_LIGHT)
                .setTitle("Getting the RC Pro 2 picture on the tablet")
                .setMessage(msg)
                .setPositiveButton("OK", null)
                .setOnDismissListener(d -> goImmersive())
                .show();
    }

    private TextView pill(String text, View.OnClickListener l) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(dp(40));
        t.setMinWidth(dp(48));
        t.setPadding(dp(14), dp(8), dp(14), dp(8));
        t.setClickable(true);
        t.setFocusable(true);
        t.setOnClickListener(v -> {
            l.onClick(v);
            scheduleHide();
        });
        return t;
    }

    // =====================================================================
    // Theme (Day / Night)
    // =====================================================================

    private GradientDrawable rounded(int fill, float radiusDp, int stroke) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(dp(radiusDp));
        if (stroke != 0) g.setStroke(dp(1), stroke);
        return g;
    }

    private void applyTheme() {
        // Day: frosted white panels, dark text. Night: mid-grey panels, light text. Orange accent.
        int panel = night ? Color.argb(235, 0x47, 0x4A, 0x4F) : Color.argb(240, 0xF7, 0xF7, 0xF5);
        int text = night ? Color.rgb(0xF2, 0xF2, 0xF2) : Color.rgb(0x1E, 0x1E, 0x1E);
        int sub = night ? Color.rgb(0xC9, 0xCB, 0xCE) : Color.rgb(0x55, 0x58, 0x5C);
        int btnFill = night ? Color.rgb(0x5A, 0x5D, 0x63) : Color.rgb(0xE6, 0xE6, 0xE3);

        topBar.setBackground(rounded(panel, 18, 0));
        waitPanel.setBackground(rounded(panel, 22, 0));
        lockBadge.setBackground(rounded(panel, 14, ACCENT));

        titleText.setTextColor(text);
        waitTitle.setTextColor(text);
        waitStatus.setTextColor(ACCENT);
        waitHelp.setTextColor(sub);
        lockBadge.setTextColor(text);

        modeChip.setBackground(rounded(Color.argb(40, 0xFF, 0x7A, 0x1A), 10, ACCENT));
        modeChip.setTextColor(night ? Color.rgb(0xFF, 0xB0, 0x78) : Color.rgb(0xB8, 0x4E, 0x00));

        String themeLabel = night ? "Day" : "Night";
        btnTheme.setText(themeLabel);
        waitThemeBtn.setText(themeLabel);
        btnScale.setText(SCALE_NAMES[scaleMode]);

        for (TextView b : new TextView[]{btnScale, btnFormat, btnRotate, btnMirror, btnLock, btnTheme, btnHelp,
                waitHelpBtn, waitThemeBtn}) {
            b.setBackground(rounded(btnFill, 12, 0));
            b.setTextColor(text);
        }
        styleToggle(btnRotate, rot180, btnFill, text);
        styleToggle(btnMirror, mirror, btnFill, text);
        waitRetryBtn.setBackground(rounded(ACCENT, 12, 0));
        waitRetryBtn.setTextColor(Color.WHITE);
        btnLock.setBackground(rounded(ACCENT, 12, 0));
        btnLock.setTextColor(Color.WHITE);
    }

    private void styleToggle(TextView b, boolean on, int offFill, int offText) {
        if (on) {
            b.setBackground(rounded(Color.argb(60, 0xFF, 0x7A, 0x1A), 12, ACCENT));
            b.setTextColor(night ? Color.WHITE : Color.rgb(0x8A, 0x3A, 0x00));
        } else {
            b.setBackground(rounded(offFill, 12, 0));
            b.setTextColor(offText);
        }
    }

    private void toggleTheme() {
        night = !night;
        prefs.edit().putBoolean(K_NIGHT, night).apply();
        applyTheme();
    }

    // =====================================================================
    // Controls
    // =====================================================================

    private void cycleScale() {
        scaleMode = (scaleMode + 1) % 3;
        prefs.edit().putInt(K_SCALE, scaleMode).apply();
        btnScale.setText(SCALE_NAMES[scaleMode]);
        layoutVideo();
        toast(scaleMode == SCALE_FIT ? "Fit: whole picture, black bars if needed"
                : scaleMode == SCALE_FILL ? "Fill: no bars, edges cropped"
                : "Stretch: fills the screen, may distort");
    }

    private void toggleRotate() {
        rot180 = !rot180;
        prefs.edit().putBoolean(K_ROT180, rot180).apply();
        applyPreviewConfig();
        applyTheme();
    }

    private void toggleMirror() {
        mirror = !mirror;
        prefs.edit().putBoolean(K_MIRROR, mirror).apply();
        applyPreviewConfig();
        applyTheme();
    }

    private void lock() {
        locked = true;
        setControlsVisible(false);
        flashLockBadge();
    }

    private void unlock() {
        locked = false;
        lockBadge.setVisibility(View.GONE);
        ui.removeCallbacks(hideLockBadge);
        if (cameraOpen) setControlsVisible(true);
        toast("Unlocked");
    }

    private void flashLockBadge() {
        lockBadge.setText("Locked · hold here 1.5 s to unlock");
        lockBadge.setVisibility(View.VISIBLE);
        ui.removeCallbacks(hideLockBadge);
        ui.postDelayed(hideLockBadge, 2500);
    }

    private void setControlsVisible(boolean show) {
        controlsVisible = show && !locked;
        topBar.setVisibility(controlsVisible ? View.VISIBLE : View.GONE);
        if (controlsVisible) scheduleHide();
        else ui.removeCallbacks(hideControls);
    }

    private void scheduleHide() {
        ui.removeCallbacks(hideControls);
        if (cameraOpen) ui.postDelayed(hideControls, CONTROLS_HIDE_MS);
    }

    // =====================================================================
    // Layout of the video surface (Fit / Fill / Stretch)
    // =====================================================================

    private void layoutVideo() {
        int cw = videoBox.getWidth(), ch = videoBox.getHeight();
        if (cw <= 0 || ch <= 0 || videoW <= 0 || videoH <= 0) return;
        int w, h;
        if (scaleMode == SCALE_STRETCH) {
            w = cw;
            h = ch;
        } else {
            float sx = (float) cw / videoW, sy = (float) ch / videoH;
            float s = scaleMode == SCALE_FILL ? Math.max(sx, sy) : Math.min(sx, sy);
            w = Math.round(videoW * s);
            h = Math.round(videoH * s);
        }
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) surfaceView.getLayoutParams();
        if (lp.width != w || lp.height != h) {
            lp.width = w;
            lp.height = h;
            lp.gravity = Gravity.CENTER;
            surfaceView.setLayoutParams(lp);
        }
    }

    // =====================================================================
    // Status panel helpers
    // =====================================================================

    private void showWaiting(String status, boolean showRetryEmphasis) {
        View scroll = (View) waitPanel.getTag();
        scroll.setVisibility(View.VISIBLE);
        waitStatus.setText(status);
        waitRetryBtn.setText(showRetryEmphasis ? "Retry now" : "Retry");
        modeChip.setText("No signal");
        setControlsVisible(false);
    }

    private void hideWaiting() {
        View scroll = (View) waitPanel.getTag();
        scroll.setVisibility(View.GONE);
    }

    private static String deviceName(UsbDevice d) {
        String n = null;
        try {
            n = d.getProductName();
        } catch (Throwable ignored) {
        }
        if (n == null || n.trim().isEmpty()) {
            n = String.format(Locale.US, "USB video device %04X:%04X", d.getVendorId(), d.getProductId());
        }
        return n.trim();
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_SHORT).show();
    }

    // =====================================================================
    // Immersive full screen
    // =====================================================================

    @SuppressWarnings("deprecation")
    private void goImmersive() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            w.getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }
}
