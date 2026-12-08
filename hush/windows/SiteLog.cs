using System.Windows.Threading;

namespace Hush;

/// <summary>
/// What each page did: opened, redirected, upgraded to https, blocked, failed (with the error).
/// Kept on this computer only, in %LocalAppData%\Hush\site-log.txt (last 3000 lines).
/// </summary>
public static class SiteLog
{
    private const int Max = 3000;
    private static readonly object Gate = new();
    private static readonly List<string> Lines = new();
    private static bool _dirty;
    private static DispatcherTimer? _timer;

    public static string FilePath => Path.Combine(Settings.Dir, "site-log.txt");
    public static event Action? Changed;

    public static void Start()
    {
        try
        {
            if (File.Exists(FilePath)) Lines.AddRange(File.ReadAllLines(FilePath).TakeLast(Max));
        }
        catch
        {
        }
        Add("START", $"Hush {typeof(App).Assembly.GetName().Version} · Windows {Environment.OSVersion.Version}");
        _timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        _timer.Tick += (_, _) => Flush();
        _timer.Start();
    }

    public static void Add(string kind, string text)
    {
        var line = $"{DateTime.Now:yyyy-MM-dd HH:mm:ss}  {kind,-8} {text}";
        lock (Gate)
        {
            Lines.Add(line);
            if (Lines.Count > Max + 200) Lines.RemoveRange(0, Lines.Count - Max);
            _dirty = true;
        }
        Changed?.Invoke();
    }

    public static string Text()
    {
        lock (Gate) return string.Join(Environment.NewLine, Lines);
    }

    public static void Clear()
    {
        lock (Gate)
        {
            Lines.Clear();
            _dirty = true;
        }
        Flush();
        Changed?.Invoke();
    }

    public static void Flush()
    {
        string[] copy;
        lock (Gate)
        {
            if (!_dirty) return;
            _dirty = false;
            copy = Lines.ToArray();
        }
        try
        {
            Directory.CreateDirectory(Settings.Dir);
            File.WriteAllLines(FilePath, copy);
        }
        catch
        {
        }
    }
}
