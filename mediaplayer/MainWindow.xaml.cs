using System.Runtime.InteropServices;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Windows.ApplicationModel.DataTransfer;
using Windows.Storage.Pickers;
using WinRT.Interop;

namespace MediaPlayer;

public sealed partial class MainWindow : Window
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr CreateWindowEx(int exStyle, string cls, string name, int style,
        int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr inst, IntPtr param);
    [DllImport("user32.dll")]
    private static extern bool MoveWindow(IntPtr hwnd, int x, int y, int w, int h, bool repaint);
    [DllImport("user32.dll")]
    private static extern bool DestroyWindow(IntPtr hwnd);

    private const int WS_CHILD = 0x40000000, WS_VISIBLE = 0x10000000, WS_CLIPSIBLINGS = 0x04000000;

    private readonly IntPtr _hwnd;
    private IntPtr _videoHwnd;
    private Mpv? _mpv;
    private readonly DispatcherTimerWrapper _timer;
    private bool _seeking;

    public MainWindow()
    {
        InitializeComponent();
        Title = "Media Player";
        _hwnd = WindowNative.GetWindowHandle(this);
        _videoHwnd = CreateWindowEx(0, "static", "", WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS,
            0, 0, 10, 10, _hwnd, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);

        try { _mpv = new Mpv(_videoHwnd); }
        catch (Exception ex) { Hint.Text = "Playback engine missing: " + ex.Message; }

        _timer = new DispatcherTimerWrapper(Tick);
        Closed += (_, _) => { _timer.Stop(); _mpv?.Dispose(); DestroyWindow(_videoHwnd); };

        var args = Environment.GetCommandLineArgs();
        if (args.Length > 1 && File.Exists(args[1])) Play(args[1]);
    }

    private void Play(string path)
    {
        if (_mpv == null) return;
        Hint.Visibility = Visibility.Collapsed;
        _mpv.Load(path);
        _timer.Start();
    }

    private void Tick()
    {
        if (_mpv == null) return;
        double pos = _mpv.Position, dur = _mpv.Duration;
        TimeText.Text = $"{Fmt(pos)} / {Fmt(dur)}";
        PlayBtn.Content = _mpv.Paused ? "" : "";
        if (dur > 0 && !_seeking)
        {
            _seeking = true;
            SeekBar.Value = pos / dur * 1000;
            _seeking = false;
        }
    }

    private static string Fmt(double s)
    {
        var t = TimeSpan.FromSeconds(Math.Max(0, s));
        return t.TotalHours >= 1 ? t.ToString(@"h\:mm\:ss") : t.ToString(@"m\:ss");
    }

    // Keep the native video window aligned with the XAML placeholder.
    private void VideoHost_SizeChanged(object sender, SizeChangedEventArgs e) => PositionVideo();

    private void PositionVideo()
    {
        var scale = Root.XamlRoot?.RasterizationScale ?? 1.0;
        var pt = VideoHost.TransformToVisual(null).TransformPoint(new Windows.Foundation.Point(0, 0));
        MoveWindow(_videoHwnd, (int)(pt.X * scale), (int)(pt.Y * scale),
            (int)(VideoHost.ActualWidth * scale), (int)(VideoHost.ActualHeight * scale), true);
    }

    private async void OpenFile_Click(object sender, RoutedEventArgs e)
    {
        var picker = new FileOpenPicker();
        InitializeWithWindow.Initialize(picker, _hwnd);
        picker.FileTypeFilter.Add("*");
        var f = await picker.PickSingleFileAsync();
        if (f != null) Play(f.Path);
    }

    private async void OpenFolder_Click(object sender, RoutedEventArgs e)
    {
        var picker = new FolderPicker();
        InitializeWithWindow.Initialize(picker, _hwnd);
        picker.FileTypeFilter.Add("*");
        var folder = await picker.PickSingleFolderAsync();
        if (folder == null) return;
        var files = Directory.EnumerateFiles(folder.Path).OrderBy(x => x, StringComparer.OrdinalIgnoreCase).ToList();
        if (files.Count == 0) return;
        Play(files[0]);
        foreach (var f in files.Skip(1)) _mpv?.Append(f);
    }

    private async void OpenUrl_Click(object sender, RoutedEventArgs e)
    {
        var box = new TextBox { PlaceholderText = "https://..." };
        var dlg = new ContentDialog
        {
            Title = "Open URL", Content = box, PrimaryButtonText = "Play", CloseButtonText = "Cancel",
            XamlRoot = Root.XamlRoot
        };
        if (await dlg.ShowAsync() == ContentDialogResult.Primary && !string.IsNullOrWhiteSpace(box.Text))
            Play(box.Text.Trim());
    }

    private void Root_DragOver(object sender, DragEventArgs e) => e.AcceptedOperation = DataPackageOperation.Copy;

    private async void Root_Drop(object sender, DragEventArgs e)
    {
        if (!e.DataView.Contains(StandardDataFormats.StorageItems)) return;
        var items = await e.DataView.GetStorageItemsAsync();
        bool first = true;
        foreach (var it in items)
        {
            if (first) { Play(it.Path); first = false; } else _mpv?.Append(it.Path);
        }
    }

    private void Play_Click(object sender, RoutedEventArgs e) => _mpv?.TogglePause();
    private void Prev_Click(object sender, RoutedEventArgs e) => _mpv?.Prev();
    private void Next_Click(object sender, RoutedEventArgs e) => _mpv?.Next();
    private void Step_Click(object sender, RoutedEventArgs e) => _mpv?.FrameStep();
    private void Audio_Click(object sender, RoutedEventArgs e) => _mpv?.CycleAudio();
    private void Subs_Click(object sender, RoutedEventArgs e) => _mpv?.CycleSubs();
    private void Shot_Click(object sender, RoutedEventArgs e) => _mpv?.Screenshot();
    private void VideoHost_Tapped(object sender, TappedRoutedEventArgs e) => _mpv?.TogglePause();

    private void VideoHost_DoubleTapped(object sender, DoubleTappedRoutedEventArgs e)
    {
        var p = AppWindow.Presenter.Kind;
        AppWindow.SetPresenter(p == Microsoft.UI.Windowing.AppWindowPresenterKind.FullScreen
            ? Microsoft.UI.Windowing.AppWindowPresenterKind.Default
            : Microsoft.UI.Windowing.AppWindowPresenterKind.FullScreen);
    }

    private void SeekBar_ValueChanged(object sender, Microsoft.UI.Xaml.Controls.Primitives.RangeBaseValueChangedEventArgs e)
    {
        if (_seeking || _mpv == null) return;
        var dur = _mpv.Duration;
        if (dur > 0) _mpv.SeekAbsolute(e.NewValue / 1000.0 * dur);
    }

    private void VolBar_ValueChanged(object sender, Microsoft.UI.Xaml.Controls.Primitives.RangeBaseValueChangedEventArgs e)
        => _mpv?.Set("volume", e.NewValue.ToString(System.Globalization.CultureInfo.InvariantCulture));

    private void Speed_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (SpeedBox.SelectedItem is ComboBoxItem it && it.Content is string s)
            _mpv?.Set("speed", s.TrimEnd('x'));
    }

    // Day / Night display mode
    private void Theme_Click(object sender, RoutedEventArgs e)
    {
        if (Content is FrameworkElement fe)
            fe.RequestedTheme = ThemeToggle.IsChecked == true ? ElementTheme.Dark : ElementTheme.Light;
    }

    private sealed class DispatcherTimerWrapper
    {
        private readonly Microsoft.UI.Xaml.DispatcherTimer _t = new() { Interval = TimeSpan.FromMilliseconds(250) };
        public DispatcherTimerWrapper(Action tick) => _t.Tick += (_, _) => tick();
        public void Start() => _t.Start();
        public void Stop() => _t.Stop();
    }
}
