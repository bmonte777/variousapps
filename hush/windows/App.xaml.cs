using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Threading;

namespace Hush;

public partial class App : Application
{
    public static Settings Settings { get; private set; } = new();

    private static Mutex? _single;
    private static readonly string PipeName = "Hush.Open." + Environment.UserName;

    [DllImport("user32.dll")]
    private static extern bool AllowSetForegroundWindow(int processId);

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        Settings = Settings.Load();
        DispatcherUnhandledException += OnUiException;
        AppDomain.CurrentDomain.UnhandledException += (_, ev) => Log(ev.ExceptionObject as Exception);
        TaskScheduler.UnobservedTaskException += (_, ev) =>
        {
            Log(ev.Exception);
            ev.SetObserved();
        };
        var url = e.Args.FirstOrDefault(a => a.StartsWith("http://", StringComparison.OrdinalIgnoreCase) || a.StartsWith("https://", StringComparison.OrdinalIgnoreCase));

        // one Hush at a time: a second start (a link clicked in another app) hands its link to the running one
        _single = new Mutex(true, "Local\\Hush.SingleInstance", out bool first);
        if (!first && SendToRunning(url ?? ""))
        {
            Shutdown();
            return;
        }
        new Thread(Listen) { IsBackground = true, Name = "hush-open" }.Start();
        var w = new MainWindow(url);
        MainWindow = w;
        w.Show();
    }

    private static bool SendToRunning(string url)
    {
        try
        {
            AllowSetForegroundWindow(-1);
            using var c = new NamedPipeClientStream(".", PipeName, PipeDirection.Out);
            c.Connect(3000);
            using var w = new StreamWriter(c) { AutoFlush = true };
            w.WriteLine(url);
            return true;
        }
        catch
        {
            return false;
        }
    }

    private void Listen()
    {
        while (true)
        {
            try
            {
                using var server = new NamedPipeServerStream(PipeName, PipeDirection.In, 1);
                server.WaitForConnection();
                using var r = new StreamReader(server);
                var line = r.ReadLine() ?? "";
                Dispatcher.BeginInvoke(new Action(() => (MainWindow as MainWindow)?.OpenFromOutside(line)));
            }
            catch
            {
                Thread.Sleep(300);
            }
        }
    }

    private void OnUiException(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        Log(e.Exception);
        e.Handled = true;
    }

    public static void Log(Exception? ex)
    {
        try
        {
            Directory.CreateDirectory(Settings.Dir);
            File.AppendAllText(Path.Combine(Settings.Dir, "crash.log"), $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {ex}\n\n");
        }
        catch
        {
        }
    }
}
