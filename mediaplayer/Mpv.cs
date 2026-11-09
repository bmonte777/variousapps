using System.Runtime.InteropServices;
using System.Text;

namespace MediaPlayer;

/// <summary>Minimal libmpv wrapper (libmpv-2.dll, which embeds FFmpeg).</summary>
internal sealed class Mpv : IDisposable
{
    private const string Lib = "libmpv-2.dll";

    [DllImport(Lib)] private static extern IntPtr mpv_create();
    [DllImport(Lib)] private static extern int mpv_initialize(IntPtr ctx);
    [DllImport(Lib)] private static extern void mpv_terminate_destroy(IntPtr ctx);
    [DllImport(Lib)] private static extern int mpv_set_option_string(IntPtr ctx, byte[] name, byte[] data);
    [DllImport(Lib)] private static extern int mpv_set_property_string(IntPtr ctx, byte[] name, byte[] data);
    [DllImport(Lib)] private static extern IntPtr mpv_get_property_string(IntPtr ctx, byte[] name);
    [DllImport(Lib)] private static extern void mpv_free(IntPtr data);
    [DllImport(Lib)] private static extern int mpv_command(IntPtr ctx, IntPtr[] args);

    private IntPtr _ctx;

    private static byte[] Z(string s) => Encoding.UTF8.GetBytes(s + "\0");

    public Mpv(IntPtr hostHwnd)
    {
        _ctx = mpv_create();
        if (_ctx == IntPtr.Zero) throw new InvalidOperationException("libmpv-2.dll could not be loaded.");
        Option("wid", hostHwnd.ToInt64().ToString());
        Option("vo", "gpu-next");
        Option("gpu-api", "d3d11");
        Option("hwdec", "auto-safe");          // D3D11VA / NVDEC / QSV with software fallback
        Option("hdr-compute-peak", "yes");
        Option("tone-mapping", "auto");
        Option("audio-channels", "auto");
        Option("keep-open", "yes");
        Option("save-position-on-quit", "yes");
        Option("sub-auto", "fuzzy");
        Option("osc", "no");
        Option("input-default-bindings", "no");
        mpv_initialize(_ctx);
    }

    public void Option(string name, string value) => mpv_set_option_string(_ctx, Z(name), Z(value));
    public void Set(string name, string value) => mpv_set_property_string(_ctx, Z(name), Z(value));

    public string Get(string name)
    {
        var p = mpv_get_property_string(_ctx, Z(name));
        if (p == IntPtr.Zero) return "";
        var s = Marshal.PtrToStringUTF8(p) ?? "";
        mpv_free(p);
        return s;
    }

    public void Command(params string[] args)
    {
        var ptrs = new IntPtr[args.Length + 1];
        for (int i = 0; i < args.Length; i++) ptrs[i] = Marshal.StringToCoTaskMemUTF8(args[i]);
        ptrs[args.Length] = IntPtr.Zero;
        try { mpv_command(_ctx, ptrs); }
        finally { for (int i = 0; i < args.Length; i++) Marshal.FreeCoTaskMem(ptrs[i]); }
    }

    public void Load(string path) => Command("loadfile", path, "replace");
    public void Append(string path) => Command("loadfile", path, "append-play");
    public void TogglePause() => Command("cycle", "pause");
    public void Seek(double seconds) => Command("seek", seconds.ToString(System.Globalization.CultureInfo.InvariantCulture), "relative");
    public void SeekAbsolute(double seconds) => Command("seek", seconds.ToString(System.Globalization.CultureInfo.InvariantCulture), "absolute");
    public void FrameStep() => Command("frame-step");
    public void CycleAudio() => Command("cycle", "audio");
    public void CycleSubs() => Command("cycle", "sub");
    public void Screenshot() => Command("screenshot");
    public void Next() => Command("playlist-next");
    public void Prev() => Command("playlist-prev");

    public double Position => double.TryParse(Get("time-pos"), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var v) ? v : 0;
    public double Duration => double.TryParse(Get("duration"), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var v) ? v : 0;
    public bool Paused => Get("pause") == "yes";

    public void Dispose()
    {
        if (_ctx != IntPtr.Zero) { mpv_terminate_destroy(_ctx); _ctx = IntPtr.Zero; }
    }
}
