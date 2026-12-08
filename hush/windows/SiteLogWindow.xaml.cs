using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;

namespace Hush;

public partial class SiteLogWindow : Window
{
    public SiteLogWindow()
    {
        InitializeComponent();
        Refresh();
        Action changed = () => Dispatcher.BeginInvoke(new Action(Refresh));
        SiteLog.Changed += changed;
        Closed += (_, _) => SiteLog.Changed -= changed;
    }

    private void Refresh()
    {
        bool atEnd = LogBox.VerticalOffset + LogBox.ViewportHeight >= LogBox.ExtentHeight - 4;
        LogBox.Text = SiteLog.Text();
        if (atEnd) LogBox.ScrollToEnd();
    }

    private void Copy_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            Clipboard.SetText(SiteLog.Text());
            Note.Text = "Copied — paste it into the chat.";
        }
        catch
        {
            Note.Text = "Could not copy.";
        }
    }

    private void Show_Click(object sender, RoutedEventArgs e)
    {
        SiteLog.Flush();
        try
        {
            Process.Start(new ProcessStartInfo("explorer.exe", $"/select,\"{SiteLog.FilePath}\"") { UseShellExecute = true });
        }
        catch
        {
        }
    }

    private void Clear_Click(object sender, RoutedEventArgs e)
    {
        SiteLog.Clear();
        Note.Text = "Cleared.";
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    private void Window_SourceInitialized(object? sender, EventArgs e)
    {
        try
        {
            var dark = Application.Current.Resources["BgBrush"] is System.Windows.Media.SolidColorBrush b && b.Color.R < 0x80 ? 1 : 0;
            DwmSetWindowAttribute(new WindowInteropHelper(this).Handle, 20, ref dark, 4);
        }
        catch
        {
        }
    }
}
