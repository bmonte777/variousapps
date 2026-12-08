package pt.brunomonte.drawer;

import android.os.SystemClock;
import com.getcapacitor.JSObject;
import java.io.IOException;

/** One running operation: counts bytes and files, tells the web UI, and notices a cancel. */
final class Job {
    interface Sink {
        void send(JSObject o);
    }

    static final class Cancelled extends IOException {
        Cancelled() {
            super("Cancelled");
        }
    }

    final String id;
    final String kind;
    private final Sink sink;
    volatile boolean cancelled;
    long done;
    long total;
    int files;
    int filesTotal;
    String name = "";
    private long last;

    Job(String id, String kind, Sink sink) {
        this.id = id;
        this.kind = kind;
        this.sink = sink;
    }

    void check() throws IOException {
        if (cancelled) throw new Cancelled();
    }

    void add(long n) {
        done += n;
        emit(false);
    }

    void emit(boolean force) {
        long now = SystemClock.uptimeMillis();
        if (!force && now - last < 120) return;
        last = now;
        send("running", null);
    }

    void send(String state, String error) {
        JSObject o = new JSObject();
        o.put("job", id);
        o.put("kind", kind);
        o.put("name", name);
        o.put("done", done);
        o.put("total", total);
        o.put("files", files);
        o.put("filesTotal", filesTotal);
        o.put("state", state);
        if (error != null) o.put("error", error);
        sink.send(o);
    }
}
