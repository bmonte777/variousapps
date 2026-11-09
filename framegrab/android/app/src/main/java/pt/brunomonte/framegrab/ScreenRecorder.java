package pt.brunomonte.framegrab;

import android.annotation.SuppressLint;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioPlaybackCaptureConfiguration;
import android.media.AudioRecord;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Surface;

import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;

/**
 * Records the virtual display into an MP4: hardware H.264 from a Surface, plus AAC sound mixed
 * from the device's own playback (Android 10+) and/or the microphone. Pauses are cut out of the
 * timeline, so the file plays straight through.
 */
final class ScreenRecorder {

    private static final String TAG = "FramegrabRec";
    static final int RATE = 48000;

    interface Listener {
        void onFinished(File file, String error);
    }

    private final File out;
    private final int width, height, fps;
    private final MediaProjection projection;
    private final boolean wantSystem, wantMic;
    private final Listener listener;

    private MediaCodec venc, aenc;
    private Surface surface;
    private MediaMuxer muxer;
    private final Object muxLock = new Object();
    private int vTrack = -1, aTrack = -1;
    private boolean muxStarted;
    private boolean expectAudio;
    private long baseUs = -1;
    private long lastVideoUs = -1, lastAudioUs = -1;
    private final List<Pending> pending = new ArrayList<>();
    private long pendingBytes;

    private AudioRecord sysRec, micRec;
    private Thread vThread, aThread;
    private volatile boolean stopping;
    private volatile boolean paused;
    private long pauseStartUs = -1;
    private final List<long[]> pauses = new ArrayList<>();
    private volatile long pausedTotalUs;
    private volatile String error;

    private static final class Pending {
        final boolean video;
        final byte[] data;
        final long pts;
        final int flags;
        Pending(boolean video, byte[] data, long pts, int flags) { this.video = video; this.data = data; this.pts = pts; this.flags = flags; }
    }

    ScreenRecorder(File out, int width, int height, int fps, MediaProjection projection, boolean system, boolean mic, Listener listener) {
        this.out = out;
        this.width = width;
        this.height = height;
        this.fps = fps;
        this.projection = projection;
        this.wantSystem = system && Build.VERSION.SDK_INT >= 29;
        this.wantMic = mic;
        this.listener = listener;
    }

    Surface surface() { return surface; }

    /** A size the H.264 encoder accepts, close to w x h (even, aligned, within its limits). */
    static int[] supportedSize(int w, int h, int fps) {
        MediaCodecInfo.VideoCapabilities caps = null;
        try {
            for (MediaCodecInfo info : new MediaCodecList(MediaCodecList.REGULAR_CODECS).getCodecInfos()) {
                if (!info.isEncoder()) continue;
                for (String t : info.getSupportedTypes()) {
                    if (t.equalsIgnoreCase(MediaFormat.MIMETYPE_VIDEO_AVC)) {
                        caps = info.getCapabilitiesForType(t).getVideoCapabilities();
                        break;
                    }
                }
                if (caps != null) break;
            }
        } catch (Exception ignored) {}
        int cw = w & ~1, ch = h & ~1;
        if (caps == null) return new int[] { cw & ~15, ch & ~15 };
        int wa = Math.max(2, caps.getWidthAlignment()), ha = Math.max(2, caps.getHeightAlignment());
        for (int i = 0; i < 12; i++) {
            int tw = Math.max(wa, (int) (w * Math.pow(0.9, i)) / wa * wa);
            int th = Math.max(ha, (int) (h * Math.pow(0.9, i)) / ha * ha);
            try {
                if (caps.areSizeAndRateSupported(tw, th, fps)) return new int[] { tw, th };
                if (caps.isSizeSupported(tw, th)) return new int[] { tw, th };
            } catch (Exception ignored) {}
        }
        return new int[] { 1280 & ~15, 720 & ~15 };
    }

    /** Prepares the encoders; after this the caller points the virtual display at surface(). */
    void prepare() throws IOException {
        MediaFormat f = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height);
        f.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
        int bitrate = (int) Math.max(3_000_000, Math.min(40_000_000, (long) width * height * fps / 10));
        f.setInteger(MediaFormat.KEY_BIT_RATE, bitrate);
        f.setInteger(MediaFormat.KEY_FRAME_RATE, fps);
        f.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);
        // Keep frames coming while the screen is still, so the timeline stays smooth.
        f.setLong(MediaFormat.KEY_REPEAT_PREVIOUS_FRAME_AFTER, 1_000_000L / fps);
        venc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);
        venc.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
        surface = venc.createInputSurface();

        muxer = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        expectAudio = openAudio();
        if (expectAudio) {
            MediaFormat af = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 2);
            af.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
            af.setInteger(MediaFormat.KEY_BIT_RATE, 160_000);
            af.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
            try {
                aenc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
                aenc.configure(af, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            } catch (Exception e) {
                Log.w(TAG, "No AAC encoder", e);
                closeAudio();
                aenc = null;
                expectAudio = false;
            }
        }
    }

    @SuppressLint("MissingPermission")
    private boolean openAudio() {
        int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_16BIT);
        int buf = Math.max(min, 8192) * 4;
        if (wantSystem) {
            try {
                AudioPlaybackCaptureConfiguration cfg = new AudioPlaybackCaptureConfiguration.Builder(projection)
                        .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                        .addMatchingUsage(AudioAttributes.USAGE_GAME)
                        .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                        .build();
                sysRec = new AudioRecord.Builder()
                        .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_IN_STEREO).build())
                        .setBufferSizeInBytes(buf)
                        .setAudioPlaybackCaptureConfig(cfg)
                        .build();
                if (sysRec.getState() != AudioRecord.STATE_INITIALIZED) { sysRec.release(); sysRec = null; }
            } catch (Throwable t) {
                Log.w(TAG, "Device sound unavailable", t);
                sysRec = null;
            }
        }
        if (wantMic) {
            try {
                micRec = new AudioRecord.Builder()
                        .setAudioSource(MediaRecorder.AudioSource.MIC)
                        .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_IN_MONO).build())
                        .setBufferSizeInBytes(buf)
                        .build();
                if (micRec.getState() != AudioRecord.STATE_INITIALIZED) { micRec.release(); micRec = null; }
            } catch (Throwable t) {
                Log.w(TAG, "Microphone unavailable", t);
                micRec = null;
            }
        }
        return sysRec != null || micRec != null;
    }

    private void closeAudio() {
        try { if (sysRec != null) { sysRec.stop(); } } catch (Exception ignored) {}
        try { if (micRec != null) { micRec.stop(); } } catch (Exception ignored) {}
        if (sysRec != null) { sysRec.release(); sysRec = null; }
        if (micRec != null) { micRec.release(); micRec = null; }
    }

    boolean hasAudio() { return expectAudio; }

    void start() {
        venc.start();
        vThread = new Thread(this::videoLoop, "framegrab-video");
        vThread.start();
        if (expectAudio) {
            aenc.start();
            try { if (sysRec != null) sysRec.startRecording(); } catch (Exception e) { Log.w(TAG, "sys start", e); }
            try { if (micRec != null) micRec.startRecording(); } catch (Exception e) { Log.w(TAG, "mic start", e); }
            aThread = new Thread(this::audioLoop, "framegrab-audio");
            aThread.start();
        }
    }

    private static long nowUs() { return System.nanoTime() / 1000; }

    void pause() {
        if (paused || stopping) return;
        paused = true;
        pauseStartUs = nowUs();
        try {
            Bundle b = new Bundle();
            b.putInt(MediaCodec.PARAMETER_KEY_SUSPEND, 1);
            venc.setParameters(b);
        } catch (Exception ignored) {}
    }

    void resume() {
        if (!paused || stopping) return;
        long now = nowUs();
        synchronized (pauses) {
            pauses.add(new long[] { pauseStartUs, now });
            pausedTotalUs += now - pauseStartUs;
        }
        paused = false;
        try {
            Bundle b = new Bundle();
            b.putInt(MediaCodec.PARAMETER_KEY_SUSPEND, 0);
            b.putInt(MediaCodec.PARAMETER_KEY_REQUEST_SYNC_FRAME, 0);
            venc.setParameters(b);
        } catch (Exception ignored) {}
    }

    /** Ends the recording on a worker thread and calls the listener when the file is complete. */
    void stop() {
        if (stopping) return;
        new Thread(() -> {
            if (paused) resume();
            stopping = true;
            try { venc.signalEndOfInputStream(); } catch (Exception e) { Log.w(TAG, "eos", e); }
            closeAudio(); // unblocks the audio reads
            join(aThread);
            join(vThread);
            boolean ok;
            synchronized (muxLock) {
                if (!muxStarted && vTrack >= 0) {
                    // The sound never got going: keep the picture.
                    expectAudio = false;
                    maybeStart();
                }
                ok = muxStarted;
                try { if (muxStarted) muxer.stop(); } catch (Exception e) { ok = false; if (error == null) error = "The video could not be finished"; }
                try { muxer.release(); } catch (Exception ignored) {}
            }
            try { venc.release(); } catch (Exception ignored) {}
            try { if (aenc != null) aenc.release(); } catch (Exception ignored) {}
            if (surface != null) surface.release();
            String err = ok ? null : (error != null ? error : "Nothing was recorded");
            listener.onFinished(out, err);
        }, "framegrab-stop").start();
    }

    private static void join(Thread t) {
        if (t == null) return;
        try { t.join(6000); } catch (InterruptedException ignored) {}
    }

    // ------------------------------------------------------------------ video
    private long adjust(long pts) {
        long off = 0;
        synchronized (pauses) {
            for (long[] p : pauses) {
                if (pts >= p[1]) off += p[1] - p[0];
                else if (pts >= p[0]) return -1; // inside a pause
            }
        }
        if (paused && pts >= pauseStartUs) return -1;
        return pts - off;
    }

    private void videoLoop() {
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        try {
            while (true) {
                int idx = venc.dequeueOutputBuffer(info, 10_000);
                if (idx == MediaCodec.INFO_TRY_AGAIN_LATER) continue;
                if (idx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    synchronized (muxLock) {
                        vTrack = muxer.addTrack(venc.getOutputFormat());
                        maybeStart();
                    }
                    continue;
                }
                if (idx < 0) continue;
                ByteBuffer buf = venc.getOutputBuffer(idx);
                boolean eos = (info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
                if (buf != null && info.size > 0 && (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) {
                    long pts = adjust(info.presentationTimeUs);
                    if (pts >= 0) write(true, buf, info, pts);
                }
                venc.releaseOutputBuffer(idx, false);
                if (eos) break;
            }
        } catch (Exception e) {
            Log.e(TAG, "video", e);
            if (error == null) error = "Video encoding stopped: " + e.getMessage();
        }
    }

    // ------------------------------------------------------------------ audio
    private void audioLoop() {
        int frames = 1024;
        short[] sys = new short[frames * 2];
        short[] mic = new short[frames];
        short[] mix = new short[frames * 2];
        ByteBuffer bytes = ByteBuffer.allocate(frames * 4).order(ByteOrder.LITTLE_ENDIAN);
        long startUs = -1;
        long done = 0;
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        try {
            // A first stretch of silence gets the AAC encoder to describe its format straight away,
            // so the file can start even if nothing is playing yet.
            startUs = nowUs();
            feed(new short[frames * 2], frames, bytes, startUs, info);
            done += frames;
            while (!stopping) {
                int n;
                int micN = 0;
                if (sysRec != null) {
                    int got = sysRec.read(sys, 0, sys.length);
                    if (got <= 0) { if (stopping) break; continue; }
                    n = got / 2;
                    if (micRec != null) {
                        micN = Math.max(0, micRec.read(mic, 0, n, AudioRecord.READ_NON_BLOCKING));
                    }
                } else {
                    int got = micRec.read(mic, 0, frames);
                    if (got <= 0) { if (stopping) break; continue; }
                    n = got;
                    micN = got;
                }
                long now = nowUs();
                if (startUs < 0) startUs = now - n * 1_000_000L / RATE;
                if (paused) continue;
                for (int i = 0; i < n; i++) {
                    int l = sysRec != null ? sys[i * 2] : 0;
                    int r = sysRec != null ? sys[i * 2 + 1] : 0;
                    if (i < micN) { l += mic[i]; r += mic[i]; }
                    mix[i * 2] = (short) Math.max(-32768, Math.min(32767, l));
                    mix[i * 2 + 1] = (short) Math.max(-32768, Math.min(32767, r));
                }
                // If the capture fell behind the clock (nothing was playing), fill the gap with silence.
                long expectUs = now - n * 1_000_000L / RATE - pausedTotalUs;
                long atUs = startUs + done * 1_000_000L / RATE;
                long gapFrames = (expectUs - atUs) * RATE / 1_000_000L;
                if (gapFrames > RATE / 10) {
                    short[] zero = new short[frames * 2];
                    while (gapFrames > 0 && !stopping) {
                        int k = (int) Math.min(frames, gapFrames);
                        feed(zero, k, bytes, startUs + done * 1_000_000L / RATE, info);
                        done += k;
                        gapFrames -= k;
                    }
                }
                feed(mix, n, bytes, startUs + done * 1_000_000L / RATE, info);
                done += n;
            }
            // end of stream
            int idx = aenc.dequeueInputBuffer(20_000);
            if (idx >= 0) aenc.queueInputBuffer(idx, 0, 0, startUs < 0 ? 0 : startUs + done * 1_000_000L / RATE, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
            drainAudio(info, true);
        } catch (Exception e) {
            Log.e(TAG, "audio", e);
        }
    }

    private void feed(short[] pcm, int frames, ByteBuffer bytes, long ptsUs, MediaCodec.BufferInfo info) {
        bytes.clear();
        bytes.asShortBuffer().put(pcm, 0, frames * 2);
        int len = frames * 4;
        int idx = aenc.dequeueInputBuffer(20_000);
        if (idx >= 0) {
            ByteBuffer in = aenc.getInputBuffer(idx);
            if (in != null) {
                in.clear();
                int put = Math.min(len, in.remaining());
                in.put(bytes.array(), 0, put);
                aenc.queueInputBuffer(idx, 0, put, ptsUs, 0);
            }
        }
        drainAudio(info, false);
    }

    private void drainAudio(MediaCodec.BufferInfo info, boolean untilEos) {
        long giveUp = System.currentTimeMillis() + 3000;
        while (true) {
            int idx = aenc.dequeueOutputBuffer(info, untilEos ? 10_000 : 0);
            if (idx == MediaCodec.INFO_TRY_AGAIN_LATER) {
                if (!untilEos || System.currentTimeMillis() > giveUp) return;
                continue;
            }
            if (idx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                synchronized (muxLock) {
                    if (!muxStarted) {
                        aTrack = muxer.addTrack(aenc.getOutputFormat());
                        maybeStart();
                    }
                }
                continue;
            }
            if (idx < 0) continue;
            ByteBuffer buf = aenc.getOutputBuffer(idx);
            boolean eos = (info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
            if (buf != null && info.size > 0 && (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && aTrack >= 0) {
                write(false, buf, info, info.presentationTimeUs);
            }
            aenc.releaseOutputBuffer(idx, false);
            if (eos) return;
        }
    }

    // ------------------------------------------------------------------ muxer
    private void maybeStart() {
        if (muxStarted || vTrack < 0) return;
        if (expectAudio && aTrack < 0) return;
        muxer.start();
        muxStarted = true;
        for (Pending p : pending) {
            MediaCodec.BufferInfo i = new MediaCodec.BufferInfo();
            i.set(0, p.data.length, p.pts, p.flags);
            writeNow(p.video, ByteBuffer.wrap(p.data), i);
        }
        pending.clear();
        pendingBytes = 0;
    }

    private void write(boolean video, ByteBuffer buf, MediaCodec.BufferInfo info, long pts) {
        synchronized (muxLock) {
            if (!muxStarted) {
                byte[] copy = new byte[info.size];
                buf.position(info.offset);
                buf.get(copy, 0, info.size);
                pending.add(new Pending(video, copy, pts, info.flags));
                pendingBytes += info.size;
                // Sound never arrived: start with the picture alone rather than lose it.
                if (expectAudio && aTrack < 0 && pendingBytes > 12_000_000) {
                    expectAudio = false;
                    maybeStart();
                }
                return;
            }
            MediaCodec.BufferInfo i = new MediaCodec.BufferInfo();
            i.set(info.offset, info.size, pts, info.flags);
            writeNow(video, buf, i);
        }
    }

    private void writeNow(boolean video, ByteBuffer buf, MediaCodec.BufferInfo info) {
        int track = video ? vTrack : aTrack;
        if (track < 0) return;
        if (baseUs < 0) {
            if (!video) return; // the file starts with the first picture
            baseUs = info.presentationTimeUs;
        }
        long pts = info.presentationTimeUs - baseUs;
        if (pts < 0) return;
        if (video) {
            if (pts <= lastVideoUs) pts = lastVideoUs + 1;
            lastVideoUs = pts;
        } else {
            if (pts <= lastAudioUs) return;
            lastAudioUs = pts;
        }
        info.presentationTimeUs = pts;
        try {
            muxer.writeSampleData(track, buf, info);
        } catch (Exception e) {
            Log.w(TAG, "write", e);
        }
    }
}
