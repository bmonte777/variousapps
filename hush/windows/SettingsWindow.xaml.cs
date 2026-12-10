using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;

namespace Hush;

public partial class SettingsWindow : Window
{
    private readonly MainWindow _owner;
    private readonly Settings _s;
    private readonly bool _loading = true;

    public SettingsWindow(MainWindow owner, Settings s)
    {
        _owner = owner;
        _s = s;
        InitializeComponent();
        BlockBox.IsChecked = s.BlockTrackers;
        HttpsBox.IsChecked = s.HttpsOnly;
        StripBox.IsChecked = s.StripParams;
        ClearBox.IsChecked = s.ClearOnExit;
        HideAdsBox.IsChecked = s.HideAds;
        CookieBox.IsChecked = s.RejectCookies;
        foreach (System.Windows.Controls.ComboBoxItem it in SleepBox.Items)
            if ((string)it.Tag == s.SleepMinutes.ToString()) SleepBox.SelectedItem = it;
        if (SleepBox.SelectedItem == null) SleepBox.SelectedIndex = 2;
        PassBox.Password = s.SyncPassphrase;
        FillHidden();
        BarBox.IsChecked = s.ShowBookmarksBar;
        var v = typeof(App).Assembly.GetName().Version;
        if (v != null) AboutText.Text = AboutText.Text.Replace("Hush 1.0", $"Hush {v.Major}.{v.Minor}.{v.Build}");
        foreach (var e in SearchEngine.All)
        {
            var r = new RadioButton { Content = e.Label, GroupName = "engine", Tag = e.Id, IsChecked = e.Id == s.Engine };
            r.Click += (_, _) =>
            {
                _s.Engine = e.Id;
                _s.Save();
            };
            EnginePanel.Children.Add(r);
        }
        ThemeSystem.IsChecked = s.Theme == "system";
        ThemeDay.IsChecked = s.Theme == "day";
        ThemeNight.IsChecked = s.Theme == "night";
        TokenBox.Password = s.GistToken;
        GistBox.Text = s.GistId;
        SyncInfo.Text = s.LastSync.Length > 0 ? "Last sync: " + s.LastSync : "";
        ShowListInfo();
        _loading = false;
    }

    private void ShowListInfo() =>
        ListInfo.Text = $"{_owner.BlocklistCount:N0} domains on the blocklist" + (_s.BlocklistInfo.Length > 0 ? " · " + _s.BlocklistInfo : "") + ".";

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    private void Window_SourceInitialized(object? sender, EventArgs e)
    {
        try
        {
            var dark = Application.Current.Resources["BgBrush"] is System.Windows.Media.SolidColorBrush b && b.Color.R < 0x80 ? 1 : 0;
            var h = new WindowInteropHelper(this).Handle;
            DwmSetWindowAttribute(h, 20, ref dark, 4);
        }
        catch
        {
        }
    }

    private void Option_Click(object sender, RoutedEventArgs e)
    {
        _s.BlockTrackers = BlockBox.IsChecked == true;
        _s.HttpsOnly = HttpsBox.IsChecked == true;
        _s.StripParams = StripBox.IsChecked == true;
        _s.ClearOnExit = ClearBox.IsChecked == true;
        _s.HideAds = HideAdsBox.IsChecked == true;
        _s.RejectCookies = CookieBox.IsChecked == true;
        _s.Save();
    }

    private void Bar_Click(object sender, RoutedEventArgs e) => _owner.SetBarVisible(BarBox.IsChecked == true);

    private void Import_Click(object sender, RoutedEventArgs e)
    {
        _owner.ShowImport(this);
        BarBox.IsChecked = _s.ShowBookmarksBar;
    }

    private void Theme_Click(object sender, RoutedEventArgs e)
    {
        if ((sender as RadioButton)?.Tag is string t)
        {
            _s.Theme = t;
            _s.Save();
            _owner.ApplyTheme();
            Window_SourceInitialized(null, EventArgs.Empty);
        }
    }

    private void Sleep_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (_loading || SleepBox.SelectedItem is not ComboBoxItem it) return;
        _s.SleepMinutes = int.Parse((string)it.Tag);
        _s.Save();
    }

    private void Pass_Changed(object sender, RoutedEventArgs e)
    {
        if (_loading) return;
        _s.SyncPassphrase = PassBox.Password;
        _s.Save();
    }

    private void FillHidden()
    {
        HiddenList.Children.Clear();
        var sites = _s.HiddenElements.Where(kv => kv.Value.Count > 0).OrderBy(kv => kv.Key).ToList();
        if (sites.Count == 0)
        {
            HiddenList.Children.Add(new TextBlock { Text = "Nothing hidden yet.", Style = (Style)FindResource("MutedText") });
            return;
        }
        foreach (var (site, sels) in sites)
        {
            var row = new Grid { Margin = new Thickness(0, 2, 0, 2) };
            row.Children.Add(new TextBlock { Text = $"{site}  ·  {sels.Count}", Style = (Style)FindResource("BodyText"), VerticalAlignment = VerticalAlignment.Center });
            var b = new Button { Content = "Show again", Style = (Style)FindResource("MenuButton"), HorizontalAlignment = HorizontalAlignment.Right };
            var key = site;
            b.Click += (_, _) =>
            {
                _s.HiddenElements.Remove(key);
                _s.Save();
                FillHidden();
            };
            row.Children.Add(b);
            HiddenList.Children.Add(row);
        }
    }

    private void Token_Changed(object sender, RoutedEventArgs e)
    {
        if (_loading) return;
        _s.GistToken = TokenBox.Password.Trim();
        _s.Save();
    }

    private void Gist_Changed(object sender, TextChangedEventArgs e)
    {
        if (_loading) return;
        _s.GistId = GistBox.Text.Trim();
        _s.Save();
    }

    private async void Sync_Click(object sender, RoutedEventArgs e)
    {
        SyncButton.IsEnabled = false;
        SyncInfo.Text = "Syncing…";
        var msg = await _owner.SyncNowAsync();
        SyncInfo.Text = msg;
        GistBox.Text = _s.GistId;
        SyncButton.IsEnabled = true;
    }

    private async void UpdateList_Click(object sender, RoutedEventArgs e)
    {
        UpdateButton.IsEnabled = false;
        ListInfo.Text = "Downloading the newest list…";
        var msg = await _owner.UpdateBlocklistAsync();
        ShowListInfo();
        ListInfo.Text += "  " + msg;
        UpdateButton.IsEnabled = true;
    }

    private async void ClearData_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            await _owner.ClearDataAsync();
            ListInfo.Text = "Browsing data cleared.";
        }
        catch
        {
            ListInfo.Text = "Could not clear data.";
        }
    }

    private void DefaultApps_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            Process.Start(new ProcessStartInfo("ms-settings:defaultapps") { UseShellExecute = true });
        }
        catch
        {
        }
    }
}
