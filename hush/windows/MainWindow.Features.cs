using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows;
using System.Windows.Input;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace Hush;

/// <summary>
/// The power features: element hiding and cookie banners, private tabs, sleeping tabs, Fire and Forget this site,
/// reader view, picture-in-picture (with a mini-player fallback) and the element blocker.
/// </summary>
public partial class MainWindow
{
    private readonly Filters _filters = new();
    private string _contentScript = "";
    private readonly Dictionary<BrowserTab, string> _scriptIds = new();
    private readonly DispatcherTimer _sleepTimer = new() { Interval = TimeSpan.FromMinutes(1) };
    private bool _privateHintShown;

    /// <summary>Site log entry, except for private tabs (they leave no trace).</summary>
    private void Log(BrowserTab t, string kind, string text)
    {
        if (!t.Private) SiteLog.Add(kind, text);
    }

    // ================================================================== element hiding + cookie banners

    private async Task InstallScriptsAsync(BrowserTab t, CoreWebView2 core)
    {
        if (_contentScript.Length == 0) return;
        try
        {
            _scriptIds[t] = await core.AddScriptToExecuteOnDocumentCreatedAsync(_contentScript);
        }
        catch (Exception ex)
        {
            App.Log(ex);
        }
    }

    /// <summary>Rebuilds the page script after a setting, the allow list or your hidden elements changed. Applies from the next page load.</summary>
    public async void RefreshContentScripts()
    {
        _filters.ClearCache();
        _contentScript = _filters.ContentScript(S);
        foreach (var t in _tabs.ToList())
        {
            var core = t.View?.CoreWebView2;
            if (core == null) continue;
            if (_scriptIds.Remove(t, out var id))
            {
                try
                {
                    core.RemoveScriptToExecuteOnDocumentCreated(id);
                }
                catch
                {
                }
            }
            await InstallScriptsAsync(t, core);
        }
    }

    /// <summary>EasyList rules for this particular site (runs as the page starts to load, and again at DOMContentLoaded).</summary>
    private void InjectSite(BrowserTab t, CoreWebView2 core)
    {
        if (t.ReaderOf != null || t.ErrorUrl != null) return;
        var src = core.Source;
        if (!src.StartsWith("http")) return;
        var host = UrlUtil.Host(src);
        if (host == null || S.IsAllowed(host)) return;
        var js = _filters.SiteScript(S, host);
        if (js.Length > 0) _ = core.ExecuteScriptAsync(js);
    }

    // ================================================================== private tabs

    private void NewPrivateTab(string? url = null)
    {
        var t = AddTab(null, true);
        SelectTab(t);
        if (url != null) _ = LoadAsync(t, url);
        else AddressBox.Focus();
        if (!_privateHintShown)
        {
            _privateHintShown = true;
            Toast("Private tab: no history, and its cookies vanish when the last private tab closes");
        }
    }

    private void MenuPrivate_Click(object sender, RoutedEventArgs e)
    {
        MenuPopup.IsOpen = false;
        NewPrivateTab();
    }

    // ================================================================== sleeping tabs

    private void StartSleepTimer()
    {
        _sleepTimer.Tick += async (_, _) => await SleepTickAsync();
        _sleepTimer.Start();
    }

    private async Task SleepTickAsync()
    {
        if (S.SleepMinutes <= 0) return;
        var limit = DateTime.Now - TimeSpan.FromMinutes(S.SleepMinutes);
        foreach (var t in _tabs.ToList())
        {
            if (t == _current || t.Sleeping || t.IsHome || t.LastActive > limit) continue;
            var core = t.View?.CoreWebView2;
            if (core == null) continue;
            try
            {
                if (core.IsDocumentPlayingAudio) continue; // music keeps playing
                core.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Low;
                if (await core.TrySuspendAsync()) t.Sleeping = true;
            }
            catch
            {
                // still visible or busy: try again next minute
            }
        }
    }

    private static void Wake(BrowserTab t)
    {
        t.LastActive = DateTime.Now;
        if (!t.Sleeping) return;
        t.Sleeping = false;
        try
        {
            var core = t.View?.CoreWebView2;
            if (core == null) return;
            core.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Normal;
            if (core.IsSuspended) core.Resume();
        }
        catch
        {
        }
    }

    // ================================================================== Fire and Forget this site

    private void MenuFire_Click(object sender, RoutedEventArgs e)
    {
        MenuPopup.IsOpen = false;
        _ = FireAsync();
    }

    private async Task FireAsync()
    {
        var answer = MessageBox.Show(this,
            "Close every tab and erase all history, cookies, cache, saved site data and the site log?\n\nYour bookmarks and settings are kept.",
            "Fire", MessageBoxButton.OKCancel, MessageBoxImage.Warning, MessageBoxResult.Cancel);
        if (answer != MessageBoxResult.OK) return;
        if (_mini) await ExitMiniAsync();
        foreach (var t in _tabs.ToList()) CloseTab(t);
        _bypass.Clear();
        _httpOk.Clear();
        _upgraded.Clear();
        try
        {
            await ClearDataAsync();
        }
        catch (Exception ex)
        {
            App.Log(ex);
        }
        S.Session = new List<string>();
        S.Save();
        SiteLog.Clear();
        Toast("Everything erased");
    }

    /// <summary>"example.co.uk" from "www.shop.example.co.uk" — close enough without a public-suffix list.</summary>
    private static string SiteOf(string host)
    {
        var p = host.Split('.');
        if (p.Length <= 2) return host;
        bool shortSecond = p[^2].Length <= 3 && p[^1].Length == 2 && p[^2] is "co" or "com" or "org" or "net" or "gov" or "edu" or "ac" or "or" or "ne" or "go";
        return string.Join('.', p.Skip(p.Length - (shortSecond ? 3 : 2)));
    }

    private static bool OnSite(string? host, string site) => host != null && (host == site || host.EndsWith("." + site));

    private void ShieldForget_Click(object sender, RoutedEventArgs e)
    {
        ShieldPopup.IsOpen = false;
        _ = ForgetSiteAsync();
    }

    private async Task ForgetSiteAsync()
    {
        var t = _current;
        var core = t?.View?.CoreWebView2;
        if (t == null || t.IsHome || core == null || t.Host == null) return;
        var site = SiteOf(t.Host);
        int cookies = 0;
        try
        {
            var cm = core.CookieManager;
            foreach (var c in await cm.GetCookiesAsync(""))
            {
                if (!OnSite(c.Domain.TrimStart('.').ToLowerInvariant(), site)) continue;
                cm.DeleteCookie(c);
                cookies++;
            }
            foreach (var origin in new[] { "https://" + t.Host, "http://" + t.Host, "https://" + site, "https://www." + site, "http://" + site, "http://www." + site }.Distinct())
                await core.CallDevToolsProtocolMethodAsync("Storage.clearDataForOrigin", JsonSerializer.Serialize(new { origin, storageTypes = "all" }));
        }
        catch (Exception ex)
        {
            App.Log(ex);
        }
        foreach (var h in _history.Items.Where(h => OnSite(UrlUtil.Host(h.Url), site)).ToList()) _history.Remove(h);
        if (_panelMode == "history") RefreshPanel();
        Log(t, "FORGOT", $"{site}: {cookies} cookies, saved data and history deleted");
        Toast($"Forgot {site}: {cookies} cookies, its saved data and history");
        core.Reload();
    }

    // ================================================================== reader view

    private void Reader_Click(object sender, RoutedEventArgs e) => _ = ToggleReaderAsync();

    private void MenuReader_Click(object sender, RoutedEventArgs e)
    {
        MenuPopup.IsOpen = false;
        _ = ToggleReaderAsync();
    }

    private async Task ToggleReaderAsync()
    {
        var t = _current;
        var core = t?.View?.CoreWebView2;
        if (t == null || t.IsHome || core == null) return;
        if (t.ReaderOf != null)
        {
            var back = t.ReaderOf;
            t.ReaderOf = null;
            if (core.CanGoBack) core.GoBack();
            else _ = LoadAsync(t, back);
            RefreshChrome();
            return;
        }
        if (t.ErrorUrl != null || t.Loading && core.Source.Length == 0) return;
        var js = _filters.ExtractScript;
        if (js.Length == 0) return;
        string? json = null;
        try
        {
            json = JsonSerializer.Deserialize<string>(await core.ExecuteScriptAsync(js));
        }
        catch
        {
        }
        if (string.IsNullOrEmpty(json))
        {
            Toast("No article on this page for reader view");
            return;
        }
        var html = _filters.ReaderPage(JsonNode.Parse(json)!, t.Url, S);
        if (Encoding.UTF8.GetByteCount(html) > 1_950_000)
        {
            Toast("This article is too long for reader view");
            return;
        }
        t.ReaderOf = t.Url;
        core.NavigateToString(html);
        RefreshChrome();
    }

    private bool HandleReaderMessage(BrowserTab t, CoreWebView2 core, string msg)
    {
        if (!msg.StartsWith("reader:")) return false;
        if (t.ReaderOf == null || !core.Source.StartsWith("data:")) return true;
        var m = msg.Substring(7);
        if (m == "exit") _ = ToggleReaderAsync();
        else if (m.StartsWith("size:") && int.TryParse(m.Substring(5), out var n)) S.ReaderSize = Math.Clamp(n, 14, 30);
        else if (m.StartsWith("font:")) S.ReaderFont = m.EndsWith("sans") ? "sans" : "serif";
        else if (m.StartsWith("theme:")) S.ReaderTheme = m.Substring(6) is "day" or "night" ? m.Substring(6) : "auto";
        S.Save();
        return true;
    }

    // ================================================================== element blocker

    private void MenuPick_Click(object sender, RoutedEventArgs e)
    {
        MenuPopup.IsOpen = false;
        _ = StartPickerAsync();
    }

    private void ShieldPick_Click(object sender, RoutedEventArgs e)
    {
        ShieldPopup.IsOpen = false;
        _ = StartPickerAsync();
    }

    private async Task StartPickerAsync()
    {
        var t = _current;
        var core = t?.View?.CoreWebView2;
        if (t == null || t.IsHome || core == null || t.ReaderOf != null || t.ErrorUrl != null)
        {
            Toast("Open a page first");
            return;
        }
        t.PickToken = Guid.NewGuid().ToString("N");
        try
        {
            await core.ExecuteScriptAsync(_filters.PickerScript(t.PickToken));
            t.View?.Focus();
        }
        catch (Exception ex)
        {
            App.Log(ex);
        }
    }

    private bool HandlePickMessage(BrowserTab t, string msg)
    {
        if (!msg.StartsWith("hush-pick:")) return false;
        var parts = msg.Split(':', 4); // hush-pick:TOKEN:hide:SELECTOR | hush-pick:TOKEN:cancel
        if (parts.Length < 3 || t.PickToken == null || parts[1] != t.PickToken) return true;
        t.PickToken = null;
        if (parts[2] == "hide" && parts.Length == 4 && parts[3].Length > 0 && t.Host != null)
        {
            if (!S.HiddenElements.TryGetValue(t.Host, out var list)) S.HiddenElements[t.Host] = list = new List<string>();
            if (!list.Contains(parts[3])) list.Add(parts[3]);
            S.Save();
            RefreshContentScripts();
            Toast($"Hidden on {UrlUtil.DisplayHost(t.Url)} from now on. Undo from the shield.");
        }
        return true;
    }

    private void ShieldUnhide_Click(object sender, RoutedEventArgs e)
    {
        ShieldPopup.IsOpen = false;
        var t = _current;
        if (t?.Host == null) return;
        if (S.HiddenElements.Remove(t.Host))
        {
            S.Save();
            RefreshContentScripts();
            t.View?.CoreWebView2?.Reload();
        }
    }

    // ================================================================== picture-in-picture

    private bool _mini;
    private Rect _miniBounds;
    private WindowState _miniState;
    private WindowStyle _miniStyle;
    private ResizeMode _miniResize;

    private void MenuPip_Click(object sender, RoutedEventArgs e)
    {
        MenuPopup.IsOpen = false;
        _ = PictureInPictureAsync();
    }

    private static async Task<string> Evaluate(CoreWebView2 core, string expression)
    {
        // DevTools evaluation counts as a click (user gesture) and waits for promises — what picture-in-picture needs
        var args = JsonSerializer.Serialize(new { expression, awaitPromise = true, userGesture = true, returnByValue = true });
        var res = JsonNode.Parse(await core.CallDevToolsProtocolMethodAsync("Runtime.evaluate", args));
        return res?["result"]?["value"]?.ToString() ?? "";
    }

    private const string BiggestVideo =
        "[...document.querySelectorAll('video')].filter(function(x){return x.readyState>0&&x.clientWidth>0})" +
        ".sort(function(a,b){return (b.clientWidth*b.clientHeight)-(a.clientWidth*a.clientHeight)})[0]";

    private async Task PictureInPictureAsync()
    {
        if (_mini)
        {
            await ExitMiniAsync();
            return;
        }
        var t = _current;
        var core = t?.View?.CoreWebView2;
        if (t == null || t.IsHome || core == null) return;
        string r;
        try
        {
            r = await Evaluate(core,
                "(async function(){if(document.pictureInPictureElement){await document.exitPictureInPicture();return 'exit'}" +
                "var v=" + BiggestVideo + ";if(!v)return 'none';" +
                "try{v.disablePictureInPicture=false;await v.requestPictureInPicture();return 'ok'}catch(e){return 'fail:'+e.name}})()");
        }
        catch (Exception ex)
        {
            App.Log(ex);
            r = "fail";
        }
        if (r == "none") Toast("No video playing on this page");
        else if (r == "ok") Toast("The video now floats above your other windows");
        else if (r != "exit") await EnterMiniAsync(core);
    }

    /// <summary>When the engine can't float the video, Hush itself becomes a small always-on-top player showing just the video.</summary>
    private async Task EnterMiniAsync(CoreWebView2 core)
    {
        string ratio;
        try
        {
            ratio = await Evaluate(core,
                "(function(){var v=" + BiggestVideo + ";if(!v)return '';" +
                "v.setAttribute('data-hush-mini','');var s=document.createElement('style');s.id='hush-mini';" +
                "s.textContent='video[data-hush-mini]{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;" +
                "z-index:2147483647!important;background:#000!important;object-fit:contain!important;transform:none!important}html,body{overflow:hidden!important}';" +
                "document.documentElement.appendChild(s);return String((v.videoWidth||16)/(v.videoHeight||9))})()");
        }
        catch
        {
            ratio = "";
        }
        if (ratio.Length == 0)
        {
            Toast("No video playing on this page");
            return;
        }
        if (_fullscreen) SetFullscreen(false, _manualFullscreen);
        double ar = double.TryParse(ratio, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var a) && a > 0.3 && a < 4 ? a : 16.0 / 9;
        _mini = true;
        _miniBounds = new Rect(Left, Top, Width, Height);
        _miniState = WindowState;
        _miniStyle = WindowStyle;
        _miniResize = ResizeMode;
        TabBar.Visibility = Visibility.Collapsed;
        ToolBar.Visibility = Visibility.Collapsed;
        BookmarksBar.Visibility = Visibility.Collapsed;
        ClosePanel();
        WindowState = WindowState.Normal;
        WindowStyle = WindowStyle.None;
        ResizeMode = ResizeMode.CanResizeWithGrip;
        Topmost = true;
        var work = SystemParameters.WorkArea;
        Width = 480;
        Height = Math.Round(480 / ar);
        Left = work.Right - Width - 24;
        Top = work.Bottom - Height - 24;
        PlaceMiniBar();
        MiniBar.IsOpen = true;
        _current?.View?.Focus();
    }

    private async Task ExitMiniAsync()
    {
        if (!_mini) return;
        _mini = false;
        MiniBar.IsOpen = false;
        try
        {
            var core = _current?.View?.CoreWebView2;
            if (core != null)
                await core.ExecuteScriptAsync("(function(){var s=document.getElementById('hush-mini');if(s)s.remove();document.querySelectorAll('[data-hush-mini]').forEach(function(v){v.removeAttribute('data-hush-mini')})})()");
        }
        catch
        {
        }
        Topmost = false;
        WindowStyle = _miniStyle;
        ResizeMode = _miniResize;
        Left = _miniBounds.Left;
        Top = _miniBounds.Top;
        Width = _miniBounds.Width;
        Height = _miniBounds.Height;
        WindowState = _miniState;
        TabBar.Visibility = Visibility.Visible;
        ToolBar.Visibility = Visibility.Visible;
        RefreshBar();
        Activate();
    }

    private void PlaceMiniBar()
    {
        MiniBar.HorizontalOffset = Math.Max(0, ActualWidth - 96 - 8);
        MiniBar.VerticalOffset = 8;
    }

    private void Window_LocationChanged(object? sender, EventArgs e)
    {
        if (!_mini || !MiniBar.IsOpen) return;
        // popups don't follow their window; nudge it
        var h = MiniBar.HorizontalOffset;
        MiniBar.HorizontalOffset = h + 0.01;
        MiniBar.HorizontalOffset = h;
    }

    private void MiniBack_Click(object sender, RoutedEventArgs e) => _ = ExitMiniAsync();

    private void MiniDrag_MouseDown(object sender, MouseButtonEventArgs e)
    {
        if (e.ChangedButton != MouseButton.Left) return;
        try
        {
            DragMove();
        }
        catch
        {
        }
        Window_LocationChanged(null, EventArgs.Empty);
    }
}
