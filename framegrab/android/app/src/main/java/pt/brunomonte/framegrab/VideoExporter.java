package pt.brunomonte.framegrab;

import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

import androidx.annotation.OptIn;
import androidx.media3.common.Effect;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.Crop;
import androidx.media3.effect.Presentation;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Trims, crops, resizes and mutes a recording into a new MP4 with Media3 Transformer. */
@OptIn(markerClass = UnstableApi.class)
final class VideoExporter {

    interface Callback {
        void progress(double fraction);
        void done(File out, String error);
    }

    static final class Options {
        long startMs = -1, endMs = -1;
        /** Crop in video pixels, or null. */
        int[] crop;
        boolean mute;
        /** Largest short side in pixels, 0 = keep. */
        int maxShort;
    }

    private VideoExporter() {}

    static int even(double v) {
        return Math.max(2, ((int) Math.round(v)) & ~1);
    }

    /** Runs on the main thread (Transformer needs a Looper). */
    static void run(Context ctx, File src, int vw, int vh, Options o, File out, Callback cb) {
        Handler main = new Handler(Looper.getMainLooper());
        main.post(() -> {
            try {
                MediaItem.Builder mb = new MediaItem.Builder().setUri(Uri.fromFile(src));
                if (o.startMs > 0 || o.endMs > 0) {
                    MediaItem.ClippingConfiguration.Builder clip = new MediaItem.ClippingConfiguration.Builder();
                    if (o.startMs > 0) clip.setStartPositionMs(o.startMs);
                    if (o.endMs > 0) clip.setEndPositionMs(o.endMs);
                    mb.setClippingConfiguration(clip.build());
                }
                List<Effect> video = new ArrayList<>();
                int cw = vw, ch = vh;
                if (o.crop != null && vw > 0 && vh > 0) {
                    int x = Math.max(0, o.crop[0]), y = Math.max(0, o.crop[1]);
                    int w = Math.min(vw - x, o.crop[2]), h = Math.min(vh - y, o.crop[3]);
                    if (w > 0 && h > 0 && (w < vw || h < vh)) {
                        // Crop works in normalised coordinates: -1..1, with y pointing up.
                        float left = -1f + 2f * x / vw;
                        float right = -1f + 2f * (x + w) / vw;
                        float top = 1f - 2f * y / vh;
                        float bottom = 1f - 2f * (y + h) / vh;
                        video.add(new Crop(left, right, bottom, top));
                        cw = w;
                        ch = h;
                    }
                }
                int shortSide = Math.min(cw, ch);
                if (o.maxShort > 0 && shortSide > o.maxShort) {
                    double k = (double) o.maxShort / shortSide;
                    video.add(Presentation.createForWidthAndHeight(even(cw * k), even(ch * k), Presentation.LAYOUT_SCALE_TO_FIT));
                } else if (!video.isEmpty()) {
                    video.add(Presentation.createForWidthAndHeight(even(cw), even(ch), Presentation.LAYOUT_SCALE_TO_FIT));
                }
                EditedMediaItem item = new EditedMediaItem.Builder(mb.build())
                        .setRemoveAudio(o.mute)
                        .setEffects(new Effects(Collections.emptyList(), video))
                        .build();
                Transformer t = new Transformer.Builder(ctx)
                        .setVideoMimeType(MimeTypes.VIDEO_H264)
                        .setAudioMimeType(MimeTypes.AUDIO_AAC)
                        .addListener(new Transformer.Listener() {
                            @Override
                            public void onCompleted(Composition composition, ExportResult result) {
                                cb.done(out, null);
                            }

                            @Override
                            public void onError(Composition composition, ExportResult result, ExportException e) {
                                //noinspection ResultOfMethodCallIgnored
                                out.delete();
                                cb.done(out, "Export failed: " + e.getMessage());
                            }
                        })
                        .build();
                //noinspection ResultOfMethodCallIgnored
                out.delete();
                t.start(item, out.getAbsolutePath());
                ProgressHolder holder = new ProgressHolder();
                Runnable poll = new Runnable() {
                    @Override
                    public void run() {
                        int state = t.getProgress(holder);
                        if (state == Transformer.PROGRESS_STATE_NOT_STARTED) return; // finished
                        if (state == Transformer.PROGRESS_STATE_AVAILABLE) cb.progress(holder.progress / 100.0);
                        main.postDelayed(this, 300);
                    }
                };
                main.postDelayed(poll, 300);
            } catch (Throwable e) {
                cb.done(out, "Export failed: " + e.getMessage());
            }
        });
    }
}
