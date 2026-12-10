using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Net;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Win32;

namespace Hush;

public sealed class Suggestion
{
    public string Title { get; init; } = "";
    public string Subtitle { get; init; } = "";
    public string Url { get; init; } = "";
}

public partial class MainWindow : Window
{
    private readonly Settings S = App.Settings;
    private readonly Blocker _blocker = new();
    private readonly BookmarkStore _bookmarks = new(Path.Combine(Settings.Dir, "bookmarks.json"));
    private readonly HistoryStore _history = new(Path.Combine(Settings.Dir, "history.json"));
    private readonly ObservableCollection<BrowserTab> _tabs = new();
    private readonly HashSet<string> _bypass = new();
    private readonly HashSet<string> _httpOk = new();
    private readonly Dictionary<string, string> _upgraded = new();
    private readonly string? _startUrl;
    private readonly DispatcherTimer _toastTimer = new() { Interval = TimeSpan.FromSeconds(2.4) };
    private readonly DispatcherTimer _saveTimer = new() { Interval = TimeSpan.FromSeconds(30) };

    private readonly List<string> _openQueue = new();
    private List<BarItem> _barItems = new();
    private readonly List<BarItem> _barOverflow = new();

    private sealed record BarItem(Bookmark? Mark, string? Folder);

    private BrowserTab? _current;
    private CoreWebView2Environment? _env;
    private string _panelMode = "";
    private bool _isDark;
    private bool _suppressTabSelection;
    private bool _closingConfirmed;
    private bool _fullscreen;
    private bool _manualFullscreen;
    private WindowState _prevState;
    private WindowStyle _prevStyle;
    private ResizeMode _prevResize;

    public MainWindow(string? startUrl)
    {
        _startUrl = startUrl;
        InitializeComponent();
        TabList.ItemsSource = _tabs;
        _tabs.CollectionChanged += (_, _) => UpdateTabWidths();
        _toastTimer.Tick += (_, _) =>
        {
            _toastTimer.Stop();
            ToastPopup.IsOpen = false;
        };
        _saveTimer.Tick += (_, _) => S.Save();
        _saveTimer.Start();
        Loaded += async (_, _) => await StartAsync();
    }

    // ------------------------------------------------------------------ start and stop

    private async Task StartAsync()
    {
        ApplyTheme();
        SiteLog.Start();
        HomeHint.Text = "Search with " + SearchEngine.ById(S.Engine).Label;
        _bookmarks.Changed += () => Dispatcher.BeginInvoke(new Action(RefreshBar));
        RefreshBar();
        await _blocker.LoadAsync();
        await _filters.LoadAsync();
        _contentScript = _filters.ContentScript(S);
        try
        {
            var opts = new CoreWebView2EnvironmentOptions
            {
                AdditionalBrowserArguments = "--disable-features=msSmartScreenProtection --disable-background-networking --no-pings --disable-breakpad"
            };
            _env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Settings.Dir, "WebView2"), opts);
            SiteLog.Add("ENGINE", "WebView2 " + _env.BrowserVersionString + (_filters.Loaded ? $" · element-hiding lists {_filters.Version}" : " · element-hiding lists missing"));
            StartSleepTimer();
        }
        catch (Exception ex)
        {
            App.Log(ex);
            MessageBox.Show(this,
                "Hush needs the Microsoft Edge WebView2 Runtime, which ships with Windows 11 and current Windows 10.\n\nInstall it from microsoft.com/edge/webview2 and start Hush again.\n\n" + ex.Message,
                "Hush", MessageBoxButton.OK, MessageBoxImage.Warning);
            Application.Current.Shutdown();
            return;
        }

        foreach (var u in S.Session)
        {
            var t = AddTab(null);
            t.PendingUrl = u;
            t.Url = u;
            t.Host = UrlUtil.Host(u);
            t.Title = UrlUtil.DisplayHost(u);
            t.Secure = u.StartsWith("https://");
            t.IsHome = false;
        }
        if (_tabs.Count == 0) AddTab(null);
        SelectTab(_tabs[Math.Clamp(S.SessionIndex, 0, _tabs.Count - 1)]);
        if (_startUrl != null) NewTab(_startUrl);
        foreach (var u in _openQueue) NewTab(u);
        _openQueue.Clear();
    }

    private void SaveSession()
    {
        var kept = _tabs.Where(t => !t.IsHome && !t.Private && t.Url.StartsWith("http")).ToList();
        S.Session = kept.Select(t => t.ReaderOf ?? t.Url).ToList();
        var idx = _current == null ? 0 : kept.IndexOf(_current);
        S.SessionIndex = Math.Max(0, idx);
    }

    private async void Window_Closing(object? sender, CancelEventArgs e)
    {
        if (!S.ClearOnExit) SaveSession();
        S.Save();
        SiteLog.Flush();
        if (S.ClearOnExit && !_closingConfirmed)
        {
            e.Cancel = true;
            _closingConfirmed = true;
            try
            {
                await ClearDataAsync();
                S.Session = new List<string>();
                S.Save();
            }
            catch
            {
            }
            Close();
        }
    }

    // ------------------------------------------------------------------ theme and title bar

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    private static bool SystemIsDark() =>
        Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1) is int i && i == 0;

    public void ApplyTheme()
    {
        _isDark = S.Theme == "night" || (S.Theme == "system" && SystemIsDark());
        var uri = new Uri(_isDark ? "Themes/Night.xaml" : "Themes/Day.xaml", UriKind.Relative);
        Application.Current.Resources.MergedDictionaries[0] = new ResourceDictionary { Source = uri };
        ThemeMenuText.Text = _isDark ? "Switch to Day" : "Switch to Night";
        foreach (var t in _tabs)
        {
            if (t.View == null) continue;
            t.View.DefaultBackgroundColor = BgDrawing();
            try
            {
                if (t.View.CoreWebView2 != null)
                    t.View.CoreWebView2.Profile.PreferredColorScheme = _isDark ? CoreWebView2PreferredColorScheme.Dark : CoreWebView2PreferredColorScheme.Light;
            }
            catch
            {
            }
        }
        ApplyTitleBar();
    }

    private System.Drawing.Color BgDrawing() => _isDark ? System.Drawing.Color.FromArgb(0x17, 0x19, 0x1B) : System.Drawing.Color.FromArgb(0xF7, 0xF6, 0xF3);

    private void Window_SourceInitialized(object? sender, EventArgs e) => ApplyTitleBar();

    private void ApplyTitleBar()
    {
        try
        {
            var h = new WindowInteropHelper(this).Handle;
            if (h == IntPtr.Zero) return;
            int dark = _isDark ? 1 : 0;
            DwmSetWindowAttribute(h, 20, ref dark, 4);
            var bg = BgDrawing();
            int cap = bg.R | (bg.G << 8) | (bg.B << 16);
            DwmSetWindowAttribute(h, 35, ref cap, 4);
            int txt = _isDark ? 0xEAE9E8 : 0x1F1D1C;
            DwmSetWindowAttribute(h, 36, ref txt, 4);
        }
        catch
        {
        }
    }

    // ------------------------------------------------------------------ tabs

    private BrowserTab AddTab(BrowserTab? parent, bool isPrivate = false)
    {
        // a tab opened from a private tab is private too
        var t = new BrowserTab { Parent = parent, Private = isPrivate || parent?.Private == true };
        t.PropertyChanged += (_, _) =>
        {
            if (t == _current) RefreshChrome();
        };
        _tabs.Add(t);
        return t;
    }

    private BrowserTab NewTab(string? url = null, BrowserTab? parent = null, bool select = true)
    {
        var t = AddTab(parent);
        if (select) SelectTab(t);
        if (url != null) _ = LoadAsync(t, url);
        return t;
    }

    private void SelectTab(BrowserTab t)
    {
        if (_current != null) _current.LastActive = DateTime.Now;
        Wake(t);
        _current = t;
        _suppressTabSelection = true;
        TabList.SelectedItem = t;
        _suppressTabSelection = false;
        UpdateVisibility();
        RefreshChrome();
        if (t.PendingUrl != null)
        {
            var p = t.PendingUrl;
            t.PendingUrl = null;
            _ = LoadAsync(t, p);
        }
        if (t.IsHome) HomeSearch.Focus();
        else t.View?.Focus();
    }

    private void CloseTab(BrowserTab t)
    {
        int idx = _tabs.IndexOf(t);
        if (idx < 0) return;
        bool wasCurrent = t == _current;
        var parent = t.Parent != null && _tabs.Contains(t.Parent) ? t.Parent : null;
        _tabs.RemoveAt(idx);
        _scriptIds.Remove(t);
        if (t.View != null)
        {
            WebHost.Children.Remove(t.View);
            try
            {
                t.View.Dispose();
            }
            catch
            {
            }
            t.View = null;
        }
        foreach (var o in _tabs.Where(o => o.Parent == t)) o.Parent = null;
        if (_tabs.Count == 0)
        {
            var n = AddTab(null);
            SelectTab(n);
        }
        else if (wasCurrent)
        {
            SelectTab(parent ?? _tabs[Math.Min(idx, _tabs.Count - 1)]);
        }
    }

    private void UpdateTabWidths()
    {
        if (_tabs.Count == 0) return;
        double avail = Math.Max(200, ActualWidth - 16 - 48);
        double w = Math.Clamp(avail / _tabs.Count, 110, 230);
        foreach (var t in _tabs) t.TabWidth = w;
    }

    private void Window_SizeChanged(object sender, SizeChangedEventArgs e)
    {
        UpdateTabWidths();
        if (_mini) PlaceMiniBar();
    }

    private void TabList_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_suppressTabSelection) return;
        if (TabList.SelectedItem is BrowserTab t && t != _current) SelectTab(t);
    }

    private void CloseTab_Click(object sender, RoutedEventArgs e)
    {
        if ((sender as FrameworkElement)?.Tag is BrowserTab t) CloseTab(t);
    }

    private void NewTab_Click(object sender, RoutedEventArgs e) => NewTabAndFocusAddress();

    private void NewTabAndFocusAddress()
    {
        NewTab();
        AddressBox.Focus();
    }

    private void UpdateVisibility()
    {
        foreach (var t in _tabs)
            if (t.View != null)
                t.View.Visibility = t == _current && !t.IsHome ? Visibility.Visible : Visibility.Collapsed;
        HomePanel.Visibility = _current == null || _current.IsHome ? Visibility.Visible : Visibility.Collapsed;
    }

    // ------------------------------------------------------------------ web views

    private Task<WebView2> EnsureView(BrowserTab t) => t.InitTask ??= InitView(t);

    private async Task<WebView2> InitView(BrowserTab t)
    {
        var v = new WebView2 { Visibility = Visibility.Collapsed, DefaultBackgroundColor = BgDrawing() };
        t.View = v;
        WebHost.Children.Add(v);
        if (t.Private)
        {
            var o = _env!.CreateCoreWebView2ControllerOptions();
            o.IsInPrivateModeEnabled = true; // in-memory profile, gone when the last private tab closes
            await v.EnsureCoreWebView2Async(_env, o);
        }
        else await v.EnsureCoreWebView2Async(_env);
        ConfigureCore(t, v);
        await InstallScriptsAsync(t, v.CoreWebView2);
        UpdateVisibility();
        return v;
    }

    private void ConfigureCore(BrowserTab t, WebView2 v)
    {
        var core = v.CoreWebView2;
        var st = core.Settings;
        st.AreDevToolsEnabled = false;
        st.IsPasswordAutosaveEnabled = false;
        st.IsGeneralAutofillEnabled = false;
        st.IsBuiltInErrorPageEnabled = false;
        try
        {
            st.IsReputationCheckingRequired = false;
        }
        catch
        {
        }
        try
        {
            core.Profile.PreferredTrackingPreventionLevel = CoreWebView2TrackingPreventionLevel.Balanced; // the blocklist does the heavy lifting; Strict broke logins and embedded content, and the shield's per-site switch could not undo it
            core.Profile.PreferredColorScheme = _isDark ? CoreWebView2PreferredColorScheme.Dark : CoreWebView2PreferredColorScheme.Light;
        }
        catch
        {
        }

        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, e) => OnRequest(t, e);
        core.NavigationStarting += (_, e) => OnNavigationStarting(t, e);
        core.NavigationCompleted += (_, e) => OnNavigationCompleted(t, core, e);
        core.ContentLoading += (_, e) =>
        {
            if (!e.IsErrorPage) InjectSite(t, core);
        };
        core.DOMContentLoaded += (_, _) => InjectSite(t, core);
        core.SourceChanged += (_, _) =>
        {
            var src = core.Source;
            if (src.StartsWith("http") && t.ErrorUrl == null)
            {
                t.Url = src;
                t.Host = UrlUtil.Host(src);
                t.Secure = src.StartsWith("https://");
            }
        };
        core.DocumentTitleChanged += (_, _) =>
        {
            if (t.ErrorUrl == null && !t.IsHome) t.Title = core.DocumentTitle;
        };
        core.HistoryChanged += (_, _) =>
        {
            t.CanBack = core.CanGoBack;
            t.CanForward = core.CanGoForward;
        };
        core.ContainsFullScreenElementChanged += (_, _) =>
        {
            if (t == _current) SetFullscreen(core.ContainsFullScreenElement, false);
        };
        core.ProcessFailed += (_, e) =>
        {
            Log(t, "CRASH", $"{e.ProcessFailedKind} · {e.Reason} · on {t.Host}");
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited || e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)
                Dispatcher.BeginInvoke(() => core.Reload());
        };
        core.WebMessageReceived += (_, e) =>
        {
            string msg;
            try
            {
                msg = e.TryGetWebMessageAsString();
            }
            catch
            {
                return;
            }
            OnInternalMessage(t, core, msg);
        };
        core.NewWindowRequested += async (_, e) =>
        {
            if (!e.IsUserInitiated)
            {
                e.Handled = true; // pop-up nobody asked for
                Log(t, "POPUP", $"blocked a pop-up the page opened by itself: {Short(e.Uri)}");
                return;
            }
            var d = e.GetDeferral();
            try
            {
                var nt = AddTab(t);
                SelectTab(nt);
                nt.IsHome = false;
                var nv = await EnsureView(nt);
                e.NewWindow = nv.CoreWebView2;
                e.Handled = true;
                UpdateVisibility();
            }
            catch (Exception ex)
            {
                App.Log(ex);
                e.Handled = true;
            }
            finally
            {
                d.Complete();
            }
        };
        core.ContextMenuRequested += (_, e) =>
        {
            var items = e.MenuItems;
            for (int i = items.Count - 1; i >= 0; i--)
            {
                var n = items[i].Name;
                if (n == "share" || n == "webCapture" || n == "webSelect" || n == "inspectElement" || n == "emoji" || n == "collections")
                    items.RemoveAt(i);
            }
            try
            {
                AddSearchItems(t, e);
            }
            catch (Exception ex)
            {
                App.Log(ex);
            }
        };
        try
        {
            // the WPF control keeps its controller private; reach it so shortcuts work while a page has focus
            var field = typeof(WebView2).GetField("_coreWebView2Controller", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic);
            var controller = field?.GetValue(v) as CoreWebView2Controller;
            if (controller != null) controller.AcceleratorKeyPressed += (_, e) =>
            {
                if (e.KeyEventKind != CoreWebView2KeyEventKind.KeyDown && e.KeyEventKind != CoreWebView2KeyEventKind.SystemKeyDown) return;
                var key = KeyInterop.KeyFromVirtualKey((int)e.VirtualKey);
                if (HandleShortcut(key, Keyboard.Modifiers)) e.Handled = true;
            };
        }
        catch
        {
        }
    }

    /// <summary>Selected text → "Search DuckDuckGo for …" and a "Search with" list of every engine.</summary>
    private void AddSearchItems(BrowserTab t, CoreWebView2ContextMenuRequestedEventArgs e)
    {
        var target = e.ContextMenuTarget;
        if (_env == null || !target.HasSelection) return;
        var text = string.Join(" ", (target.SelectionText ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        if (text.Length == 0) return;
        if (text.Length > 400) text = text.Substring(0, 400);
        var shown = text.Length > 32 ? text.Substring(0, 32).TrimEnd() + "…" : text;
        var items = e.MenuItems;
        int at = 0;

        CoreWebView2ContextMenuItem Command(string label, string url)
        {
            var item = _env.CreateContextMenuItem(label, null, CoreWebView2ContextMenuItemKind.Command);
            item.CustomItemSelected += (_, _) => Dispatcher.BeginInvoke(new Action(() => NewTab(url, t)));
            return item;
        }

        // selected text that is an address (example.com/page) can be opened directly
        var asUrl = UrlUtil.ToUrl(text, SearchEngine.All[0]);
        if (!text.Contains(' ') && !asUrl.StartsWith(SearchEngine.All[0].SearchUrl("")))
            items.Insert(at++, Command($"Open “{shown}” in a new tab", asUrl));

        var def = SearchEngine.ById(S.Engine);
        items.Insert(at++, Command($"Search {def.Label} for “{shown}”", def.SearchUrl(text)));

        var sub = _env.CreateContextMenuItem("Search with", null, CoreWebView2ContextMenuItemKind.Submenu);
        foreach (var eng in SearchEngine.All) sub.Children.Add(Command(eng.Label, eng.SearchUrl(text)));
        sub.Children.Add(_env.CreateContextMenuItem("", null, CoreWebView2ContextMenuItemKind.Separator));
        foreach (var eng in SearchEngine.Extras) sub.Children.Add(Command(eng.Label, eng.SearchUrl(text)));
        items.Insert(at++, sub);
        if (items.Count > at) items.Insert(at, _env.CreateContextMenuItem("", null, CoreWebView2ContextMenuItemKind.Separator));
    }

    private void OnRequest(BrowserTab t, CoreWebView2WebResourceRequestedEventArgs e)
    {
        if (!Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out var u) || (u.Scheme != "http" && u.Scheme != "https")) return;
        if (S.BlockTrackers)
        {
            var host = u.Host.ToLowerInvariant();
            if (host != t.Host && !_bypass.Contains(host) && !S.IsAllowed(t.Host) && !S.IsAllowed(host) && _blocker.IsBlocked(host))
            {
                e.Response = _env!.CreateWebResourceResponse(null, 204, "Blocked", "");
                t.BlockedCount++;
                S.BlockedTotal++;
                if (t.BlockedHosts.Add(host)) Log(t, "BLOCKED", $"{host}  ({e.ResourceContext.ToString().ToLowerInvariant()} on {t.Host})");
                return;
            }
        }
        try
        {
            e.Request.Headers.SetHeader("Sec-GPC", "1");
            e.Request.Headers.SetHeader("DNT", "1");
        }
        catch
        {
        }
    }

    /// <summary>Strips tracking parameters and upgrades http to https, as the privacy settings say.</summary>
    private string Rewrite(string url)
    {
        var t = url;
        if (S.StripParams) t = UrlUtil.StripTracking(t);
        if (S.HttpsOnly && t.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
        {
            var h = UrlUtil.Host(t);
            if (h != null && !UrlUtil.IsLocalHost(h) && !_httpOk.Contains(h))
            {
                var up = "https://" + t.Substring(7);
                _upgraded[up] = t;
                t = up;
            }
        }
        return t;
    }

    private bool IsBlockedPage(string url)
    {
        if (!S.BlockTrackers) return false;
        var h = UrlUtil.Host(url);
        if (h == null || _bypass.Contains(h) || S.IsAllowed(h)) return false;
        return _blocker.IsBlocked(h);
    }

    private async Task LoadAsync(BrowserTab t, string url)
    {
        try
        {
            var v = await EnsureView(t);
            t.PendingUrl = null;
            t.ErrorUrl = null;
            t.IsHome = false;
            var target = Rewrite(url);
            t.Url = target;
            t.Host = UrlUtil.Host(target);
            t.Secure = target.StartsWith("https://");
            UpdateVisibility();
            if (target != url) Log(t, target.StartsWith("https://") && url.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ? "UPGRADE" : "CLEANED", $"{Short(url)}  →  {Short(target)}");
            if (IsBlockedPage(target))
            {
                Log(t, "BLOCKED", $"page {UrlUtil.Host(target)} is on the blocklist — shown the Blocked page");
                t.ErrorUrl = target;
                v.CoreWebView2.NavigateToString(BlockedHtml(target));
            }
            else
            {
                v.CoreWebView2.Navigate(target);
            }
            if (t == _current) v.Focus();
        }
        catch (Exception ex)
        {
            App.Log(ex);
            Toast("Could not open that page");
        }
    }

    private void NavigateInput(BrowserTab t, string input)
    {
        var url = UrlUtil.ToUrl(input, SearchEngine.ById(S.Engine));
        if (url.Length > 0) _ = LoadAsync(t, url);
    }

    private void OnNavigationStarting(BrowserTab t, CoreWebView2NavigationStartingEventArgs e)
    {
        var uri = e.Uri;
        if (t.IsHome)
        {
            e.Cancel = true; // Home was pressed: the page behind it may not pull the tab back
            return;
        }
        if (uri.StartsWith("data:") || uri.StartsWith("about:")) return;
        if (!uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase) && !uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            if (!e.IsUserInitiated)
            {
                e.Cancel = true; // other apps only open when you actually clicked
                Log(t, "STOPPED", $"{uri.Split(':')[0]}: link the page opened by itself (not clicked) — {Short(uri)}");
            }
            return;
        }
        // a site that sends https back to http would bounce forever: stop and offer the http version
        if (e.IsRedirected && S.HttpsOnly && uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
        {
            var https = "https://" + uri.Substring(7);
            if (_upgraded.ContainsKey(https))
            {
                e.Cancel = true;
                Log(t, "HTTPS", $"{UrlUtil.Host(uri)} sends https back to http (redirect loop) — showing the choice page");
                t.ErrorUrl = https;
                t.Loading = false;
                Dispatcher.BeginInvoke(() => t.View?.CoreWebView2?.NavigateToString(HttpsFailedHtml(https, uri)));
                return;
            }
        }
        if (Rewrite(uri) != uri || IsBlockedPage(uri))
        {
            e.Cancel = true;
            Dispatcher.BeginInvoke(() => _ = LoadAsync(t, uri));
            return;
        }
        t.ReaderOf = null;
        t.PickToken = null;
        Log(t, e.IsRedirected ? "REDIRECT" : "OPEN", Short(uri));
        t.BlockedHosts.Clear();
        t.ErrorUrl = null;
        t.Url = uri;
        t.Host = UrlUtil.Host(uri);
        t.Secure = uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase);
        t.BlockedCount = 0;
        t.IsHome = false;
        t.Loading = true;
    }

    private void OnNavigationCompleted(BrowserTab t, CoreWebView2 core, CoreWebView2NavigationCompletedEventArgs e)
    {
        t.Loading = false;
        t.CanBack = core.CanGoBack;
        t.CanForward = core.CanGoForward;
        int status = 0;
        try
        {
            status = e.HttpStatusCode;
        }
        catch
        {
        }
        if (e.IsSuccess)
        {
            if (t.ErrorUrl == null && core.Source.StartsWith("http"))
            {
                if (!t.Private) _history.Add(core.Source, core.DocumentTitle);
                var blocked = t.BlockedHosts.Count == 0 ? "nothing blocked" : $"{t.BlockedCount} blocked from {t.BlockedHosts.Count} domain{(t.BlockedHosts.Count == 1 ? "" : "s")}";
                Log(t, status >= 400 ? "HTTP " + status : "LOADED", $"{Short(core.Source)}  · {blocked}" + (status >= 400 ? "  · the site itself answered with an error" : ""));
            }
            return;
        }
        if (e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled || t.ErrorUrl != null) return;
        var failing = t.Url;
        if (!failing.StartsWith("http")) return;
        Log(t, "ERROR", $"{Short(failing)}  · {e.WebErrorStatus}" + (status > 0 ? $" · HTTP {status}" : "") + (_upgraded.ContainsKey(failing) ? " · (address was upgraded to https)" : ""));
        t.ErrorUrl = failing;
        if (_upgraded.TryGetValue(failing, out var original) && e.WebErrorStatus != CoreWebView2WebErrorStatus.HostNameNotResolved)
            core.NavigateToString(HttpsFailedHtml(failing, original));
        else
            core.NavigateToString(ErrorHtml(failing, ErrorText(e.WebErrorStatus)));
    }

    private static string ErrorText(CoreWebView2WebErrorStatus s) => s switch
    {
        CoreWebView2WebErrorStatus.HostNameNotResolved => "The address could not be found.",
        CoreWebView2WebErrorStatus.CannotConnect => "The site refused the connection.",
        CoreWebView2WebErrorStatus.ConnectionAborted or CoreWebView2WebErrorStatus.ConnectionReset or CoreWebView2WebErrorStatus.Disconnected => "The connection was interrupted.",
        CoreWebView2WebErrorStatus.Timeout => "The site took too long to answer.",
        CoreWebView2WebErrorStatus.CertificateCommonNameIsIncorrect or CoreWebView2WebErrorStatus.CertificateExpired or
            CoreWebView2WebErrorStatus.ClientCertificateContainsErrors or CoreWebView2WebErrorStatus.CertificateRevoked or
            CoreWebView2WebErrorStatus.CertificateIsInvalid => "This site's security certificate is not trusted. Hush will not load it.",
        _ => "The page could not be loaded (" + s + ")."
    };

    private void OnInternalMessage(BrowserTab t, CoreWebView2 core, string msg)
    {
        if (HandlePickMessage(t, msg) || HandleReaderMessage(t, core, msg)) return;
        // only our own error / blocked pages may talk to the browser
        if (t.ErrorUrl == null || !core.Source.StartsWith("data:")) return;
        int i = msg.IndexOf(':');
        if (i < 0) return;
        var kind = msg.Substring(0, i);
        var url = msg.Substring(i + 1);
        if (!url.StartsWith("http")) return;
        var host = UrlUtil.Host(url);
        switch (kind)
        {
            case "bypass":
                if (host != null) _bypass.Add(host);
                Log(t, "ALLOWED", $"{host} opened anyway from the blocked page");
                break;
            case "http":
                if (host != null) _httpOk.Add(host);
                Log(t, "HTTP OK", $"{host} opened over plain http");
                break;
        }
        Dispatcher.BeginInvoke(() => _ = LoadAsync(t, url));
    }

    // ------------------------------------------------------------------ chrome state

    private void RefreshChrome()
    {
        var t = _current;
        if (t == null) return;
        BackButton.IsEnabled = (t.CanBack && !t.IsHome) || (t.Parent != null && _tabs.Contains(t.Parent)) ||
                               (t.IsHome && (_tabs.Count > 1 || (t.View != null && t.Url.StartsWith("http"))));
        ForwardButton.IsEnabled = t.CanForward && !t.IsHome;
        HomeButton.IsEnabled = !t.IsHome;
        PrintButton.IsEnabled = !t.IsHome;
        ReaderButton.IsEnabled = !t.IsHome;
        ReaderButton.SetResourceReference(Control.ForegroundProperty, t.ReaderOf != null ? "AccentBrush" : "TextBrush");
        ReaderButton.ToolTip = t.ReaderOf != null ? "Leave reader view (F9)" : "Reader view (F9)";
        AddressBorder.BorderThickness = new Thickness(t.Private ? 1.5 : 0);
        AddressHint.Text = t.Private ? "Search or enter address — private" : "Search or enter address";
        ReloadButton.Content = t.Loading ? "" : "";
        ReloadButton.IsEnabled = !t.IsHome;
        bool safe = t.IsHome || t.Secure;
        ShieldGlyph.Text = safe ? "" : "";
        ShieldGlyph.SetResourceReference(TextBlock.ForegroundProperty, safe ? "AccentBrush" : "ErrorBrush");
        BlockedBadge.Visibility = t.BlockedCount > 0 ? Visibility.Visible : Visibility.Collapsed;
        BlockedText.Text = Math.Min(t.BlockedCount, 99).ToString();
        bool bookmarked = !t.IsHome && t.Url.Length > 0 && _bookmarks.FindByUrl(t.Url) != null;
        StarButton.Content = bookmarked ? "" : "";
        StarButton.SetResourceReference(Control.ForegroundProperty, bookmarked ? "AccentBrush" : "TextBrush");
        StarButton.IsEnabled = !t.IsHome;
        if (!AddressBox.IsKeyboardFocused) AddressBox.Text = t.IsHome ? "" : (t.ReaderOf != null ? "Reader · " : "") + UrlUtil.DisplayHost(t.Url);
        Title = t.IsHome ? "Hush" : t.Title + " – Hush";
        UpdateVisibility();
        if (t.IsHome)
        {
            var marks = _bookmarks.Visible().Take(12).ToList();
            HomeTiles.ItemsSource = marks;
            HomeEmpty.Visibility = marks.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
            HomeImport.Visibility = HomeEmpty.Visibility;
            HomeStats.Text = S.BlockedTotal == 0 ? "Ads and trackers are blocked." : $"{S.BlockedTotal:N0} ads and trackers blocked so far.";
        }
    }

    private void Toast(string text)
    {
        ToastText.Text = text;
        ToastPopup.HorizontalOffset = Math.Max(10, (Body.ActualWidth - 280) / 2);
        ToastPopup.VerticalOffset = Math.Max(10, Body.ActualHeight - 80);
        ToastPopup.IsOpen = true;
        _toastTimer.Stop();
        _toastTimer.Start();
    }

    // ------------------------------------------------------------------ toolbar

    private void Back_Click(object sender, RoutedEventArgs e) => GoBack();

    private void GoBack()
    {
        var t = _current;
        if (t == null) return;
        var core = t.View?.CoreWebView2;
        if (t.IsHome && core != null && t.Url.StartsWith("http"))
        {
            t.IsHome = false;
            t.Title = core.DocumentTitle;
            RefreshChrome();
            t.View?.Focus();
            return;
        }
        if (!t.IsHome && core != null && core.CanGoBack)
        {
            core.GoBack();
            return;
        }
        var parent = t.Parent != null && _tabs.Contains(t.Parent) ? t.Parent : null;
        if (parent != null)
        {
            CloseTab(t);
            SelectTab(parent);
        }
        else if (t.IsHome && _tabs.Count > 1) CloseTab(t);
    }

    private void Home_Click(object sender, RoutedEventArgs e) => GoHome();

    /// <summary>Shows Hush's home page in this tab; Back returns to the page.</summary>
    private void GoHome()
    {
        var t = _current;
        if (t == null || t.IsHome) return;
        try
        {
            t.View?.CoreWebView2?.Stop();
        }
        catch
        {
        }
        t.Loading = false;
        t.BlockedCount = 0;
        t.IsHome = true;
        t.Title = "";
        RefreshChrome();
        HomeSearch.Focus();
    }

    private void Print_Click(object sender, RoutedEventArgs e) => _ = SavePdfAsync();
    private void MenuPdf_Click(object sender, RoutedEventArgs e) { MenuPopup.IsOpen = false; _ = SavePdfAsync(); }
    private void MenuPrint_Click(object sender, RoutedEventArgs e) { MenuPopup.IsOpen = false; ShowPrint(); }

    private CoreWebView2? PrintablePage()
    {
        var t = _current;
        var core = t?.View?.CoreWebView2;
        if (t == null || t.IsHome || core == null)
        {
            Toast("Open a page first");
            return null;
        }
        return core;
    }

    /// <summary>The page as a PDF file, with its backgrounds and without the browser's header and footer.</summary>
    private async Task SavePdfAsync()
    {
        var core = PrintablePage();
        if (core == null || _env == null) return;
        var name = string.Join(" ", (_current!.Title.Length > 0 ? _current.Title : UrlUtil.DisplayHost(_current.Url))
            .Split(Path.GetInvalidFileNameChars(), StringSplitOptions.RemoveEmptyEntries)).Trim();
        if (name.Length > 80) name = name.Substring(0, 80).Trim();
        var dlg = new SaveFileDialog
        {
            Title = "Save page as PDF",
            Filter = "PDF file (*.pdf)|*.pdf",
            FileName = (name.Length > 0 ? name : "Hush page") + ".pdf",
            InitialDirectory = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments)
        };
        if (dlg.ShowDialog(this) != true) return;
        try
        {
            var ps = _env.CreatePrintSettings();
            ps.ShouldPrintBackgrounds = true;
            ps.ShouldPrintHeaderAndFooter = false;
            Toast("Saving PDF…");
            bool ok = await core.PrintToPdfAsync(dlg.FileName, ps);
            Toast(ok ? "Saved " + Path.GetFileName(dlg.FileName) : "Could not save the PDF");
        }
        catch (Exception ex)
        {
            App.Log(ex);
            Toast("Could not save the PDF");
        }
    }

    /// <summary>The print preview, with your printers and Save as PDF.</summary>
    private void ShowPrint()
    {
        var core = PrintablePage();
        if (core == null) return;
        try
        {
            core.ShowPrintUI(CoreWebView2PrintDialogKind.Browser);
        }
        catch (Exception ex)
        {
            App.Log(ex);
            Toast("Printing isn't available");
        }
    }

    private void Forward_Click(object sender, RoutedEventArgs e)
    {
        var core = _current?.View?.CoreWebView2;
        if (core != null && core.CanGoForward) core.GoForward();
    }

    private void Reload_Click(object sender, RoutedEventArgs e) => ReloadOrStop();

    private void ReloadOrStop()
    {
        var t = _current;
        if (t == null || t.IsHome) return;
        var core = t.View?.CoreWebView2;
        if (t.Loading)
        {
            core?.Stop();
            t.Loading = false;
        }
        else if (t.ErrorUrl != null) _ = LoadAsync(t, t.ErrorUrl);
        else core?.Reload();
    }

    private void Star_Click(object sender, RoutedEventArgs e) => ToggleBookmark();

    private void ToggleBookmark()
    {
        var t = _current;
        if (t == null || t.IsHome || t.Url.Length == 0) return;
        var existing = _bookmarks.FindByUrl(t.Url);
        if (existing != null)
        {
            _bookmarks.Remove(existing);
            Toast("Bookmark removed");
        }
        else
        {
            _bookmarks.Add(t.Title, t.Url);
            Toast("Bookmarked");
        }
        RefreshChrome();
        if (_panelMode == "bookmarks") RefreshPanel();
    }

    private void Shield_Click(object sender, RoutedEventArgs e)
    {
        var t = _current;
        if (t == null) return;
        if (t.IsHome)
        {
            ShieldHost.Text = "Hush";
            ShieldSecure.Text = $"{_blocker.Count:N0} domains on the blocklist.";
            ShieldSecure.SetResourceReference(TextBlock.ForegroundProperty, "MutedBrush");
            ShieldBlocked.Text = $"{S.BlockedTotal:N0} requests blocked so far.";
            ShieldTotal.Text = "";
            ShieldHosts.Visibility = Visibility.Collapsed;
            ShieldToggle.Visibility = Visibility.Collapsed;
        }
        else
        {
            ShieldHost.Text = t.Host ?? UrlUtil.DisplayHost(t.Url);
            ShieldSecure.Text = t.Secure ? "Secure connection (https)" : "Not secure — anyone on the network can read this page";
            ShieldSecure.SetResourceReference(TextBlock.ForegroundProperty, t.Secure ? "AccentBrush" : "ErrorBrush");
            ShieldBlocked.Text = $"{t.BlockedCount} ads and trackers blocked on this page";
            ShieldTotal.Text = $"{S.BlockedTotal:N0} in total";
            var hosts = t.BlockedHosts.OrderBy(h => h).ToList();
            ShieldHosts.Text = hosts.Count == 0 ? "" : string.Join("\n", hosts.Take(12)) + (hosts.Count > 12 ? $"\n… and {hosts.Count - 12} more" : "");
            ShieldHosts.Visibility = hosts.Count == 0 ? Visibility.Collapsed : Visibility.Visible;
            ShieldToggle.Visibility = Visibility.Visible;
            ShieldToggle.IsChecked = !S.IsAllowed(t.Host);
        }
        int hiddenHere = t.Host != null && S.HiddenElements.TryGetValue(t.Host, out var hl) ? hl.Count : 0;
        ShieldHidden.Text = hiddenHere == 0 ? "" : $"You hid {hiddenHere} element{(hiddenHere == 1 ? "" : "s")} on this site.";
        ShieldHidden.Visibility = hiddenHere == 0 ? Visibility.Collapsed : Visibility.Visible;
        ShieldUnhide.Visibility = ShieldHidden.Visibility;
        ShieldActions.Visibility = t.IsHome ? Visibility.Collapsed : Visibility.Visible;
        ShieldPopup.IsOpen = true;
    }

    private void ShieldToggle_Click(object sender, RoutedEventArgs e)
    {
        var t = _current;
        if (t?.Host == null) return;
        S.SetAllowed(t.Host, ShieldToggle.IsChecked != true);
        ShieldPopup.IsOpen = false;
        RefreshContentScripts();
        ReloadOrStop();
    }

    private void Menu_Click(object sender, RoutedEventArgs e) => MenuPopup.IsOpen = true;
    private void MenuNewTab_Click(object sender, RoutedEventArgs e) { MenuPopup.IsOpen = false; NewTabAndFocusAddress(); }
    private void MenuBookmarks_Click(object sender, RoutedEventArgs e) { MenuPopup.IsOpen = false; OpenPanel("bookmarks"); }
    private void MenuHistory_Click(object sender, RoutedEventArgs e) { MenuPopup.IsOpen = false; OpenPanel("history"); }
    private void MenuSettings_Click(object sender, RoutedEventArgs e) { MenuPopup.IsOpen = false; ShowSettings(); }
    private void MenuClear_Click(object sender, RoutedEventArgs e) { MenuPopup.IsOpen = false; _ = ClearAndToast(); }
    private void MenuExit_Click(object sender, RoutedEventArgs e) { MenuPopup.IsOpen = false; Close(); }

    private void MenuTheme_Click(object sender, RoutedEventArgs e)
    {
        MenuPopup.IsOpen = false;
        S.Theme = _isDark ? "day" : "night";
        S.Save();
        ApplyTheme();
    }

    private async Task ClearAndToast()
    {
        try
        {
            await ClearDataAsync();
            Toast("Browsing data cleared");
        }
        catch (Exception ex)
        {
            App.Log(ex);
            Toast("Could not clear data");
        }
    }

    public async Task ClearDataAsync()
    {
        var v = await EnsureView(_current ?? _tabs[0]);
        await v.CoreWebView2.Profile.ClearBrowsingDataAsync();
        _history.Clear();
        if (_panelMode == "history") RefreshPanel();
    }

    public async Task<string> UpdateBlocklistAsync()
    {
        try
        {
            var m = await _blocker.UpdateAsync();
            S.BlocklistInfo = "Updated " + DateTime.Now.ToString("yyyy-MM-dd");
            S.Save();
            return m;
        }
        catch (Exception ex)
        {
            return "Update failed: " + ex.Message;
        }
    }

    public Task<string> SyncNowAsync() => GistSync.SyncAsync(S, _bookmarks);

    public int BlocklistCount => _blocker.Count;

    private void ShowSettings()
    {
        var w = new SettingsWindow(this, S) { Owner = this };
        w.ShowDialog();
        RefreshContentScripts();
        HomeHint.Text = "Search with " + SearchEngine.ById(S.Engine).Label;
        ApplyTheme();
        RefreshChrome();
    }

    // ------------------------------------------------------------------ address bar

    private void Address_GotFocus(object sender, KeyboardFocusChangedEventArgs e)
    {
        var t = _current;
        AddressBox.Text = t == null || t.IsHome ? "" : t.Url;
        AddressBox.SelectAll();
    }

    private void Address_LostFocus(object sender, KeyboardFocusChangedEventArgs e)
    {
        Dispatcher.BeginInvoke(DispatcherPriority.Background, new Action(() =>
        {
            if (!SuggestList.IsMouseOver) SuggestPopup.IsOpen = false;
            if (!AddressBox.IsKeyboardFocused) RefreshChrome();
        }));
    }

    private void Address_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter)
        {
            var text = AddressBox.Text;
            SuggestPopup.IsOpen = false;
            _current?.View?.Focus();
            if (_current != null) NavigateInput(_current, text);
            e.Handled = true;
        }
        else if (e.Key == Key.Escape)
        {
            SuggestPopup.IsOpen = false;
            _current?.View?.Focus();
            RefreshChrome();
            e.Handled = true;
        }
        else if (e.Key == Key.Down && SuggestPopup.IsOpen && SuggestList.Items.Count > 0)
        {
            SuggestList.SelectedIndex = Math.Min(SuggestList.SelectedIndex + 1, SuggestList.Items.Count - 1);
            e.Handled = true;
        }
        else if (e.Key == Key.Up && SuggestPopup.IsOpen && SuggestList.Items.Count > 0)
        {
            SuggestList.SelectedIndex = Math.Max(SuggestList.SelectedIndex - 1, 0);
            e.Handled = true;
        }
    }

    private void Address_TextChanged(object sender, TextChangedEventArgs e)
    {
        AddressHint.Visibility = AddressBox.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed;
        if (!AddressBox.IsKeyboardFocused) return;
        var text = AddressBox.Text.Trim();
        if (text.Length == 0 || (_current != null && text == _current.Url))
        {
            SuggestPopup.IsOpen = false;
            return;
        }
        var list = new List<Suggestion> { new() { Title = "Search for \"" + text + "\"", Subtitle = "", Url = text } };
        var marks = _bookmarks.Visible().Where(b => b.Title.Contains(text, StringComparison.OrdinalIgnoreCase) || b.Url.Contains(text, StringComparison.OrdinalIgnoreCase)).Take(4).ToList();
        list.AddRange(marks.Select(b => new Suggestion { Title = "★  " + b.Title, Subtitle = b.Url, Url = b.Url }));
        list.AddRange(_history.Items
            .Where(h => (h.Title.Contains(text, StringComparison.OrdinalIgnoreCase) || h.Url.Contains(text, StringComparison.OrdinalIgnoreCase)) && marks.All(m => m.Url != h.Url))
            .GroupBy(h => h.Url).Select(g => g.First()).Take(4)
            .Select(h => new Suggestion { Title = h.Heading, Subtitle = h.Url, Url = h.Url }));
        SuggestList.ItemsSource = list;
        SuggestList.Width = Math.Max(240, AddressBorder.ActualWidth - 24);
        SuggestPopup.IsOpen = true;
    }

    private void SuggestList_Click(object sender, MouseButtonEventArgs e)
    {
        var d = e.OriginalSource as DependencyObject;
        while (d != null && d is not ListBoxItem) d = VisualTreeHelper.GetParent(d) ?? LogicalTreeHelper.GetParent(d);
        if (d is ListBoxItem item && item.DataContext is Suggestion s)
        {
            SuggestPopup.IsOpen = false;
            _current?.View?.Focus();
            if (_current != null) NavigateInput(_current, s.Url);
        }
    }

    // ------------------------------------------------------------------ home page

    private void HomeSearch_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key != Key.Enter || _current == null) return;
        var text = HomeSearch.Text;
        HomeSearch.Text = "";
        NavigateInput(_current, text);
        e.Handled = true;
    }

    private void HomeSearch_TextChanged(object sender, TextChangedEventArgs e) =>
        HomeHint.Visibility = HomeSearch.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed;

    private void Tile_Click(object sender, RoutedEventArgs e)
    {
        if ((sender as FrameworkElement)?.Tag is string url && _current != null) _ = LoadAsync(_current, url);
    }

    // ------------------------------------------------------------------ side panel (bookmarks, history)

    private void OpenPanel(string mode)
    {
        if (_panelMode == mode)
        {
            ClosePanel();
            return;
        }
        _panelMode = mode;
        PanelTitle.Text = mode == "bookmarks" ? "Bookmarks" : "History";
        PanelSearch.Text = "";
        PanelFooter.Children.Clear();
        if (mode == "bookmarks")
        {
            PanelFooter.Children.Add(FooterButton("Sync", async () =>
            {
                Toast("Syncing…");
                Toast(await SyncNowAsync());
                RefreshPanel();
            }));
            PanelFooter.Children.Add(FooterButton("Import", () => ShowImport(this)));
            PanelFooter.Children.Add(FooterButton("Export", ExportBookmarks));
        }
        else
        {
            PanelFooter.Children.Add(FooterButton("Clear history", () =>
            {
                _history.Clear();
                RefreshPanel();
            }));
        }
        SidePanel.Visibility = Visibility.Visible;
        PanelColumn.Width = new GridLength(340);
        RefreshPanel();
    }

    private Button FooterButton(string text, Action action)
    {
        var b = new Button { Content = text, Style = (Style)FindResource("MenuButton"), Margin = new Thickness(0, 0, 4, 0) };
        b.Click += (_, _) => action();
        return b;
    }

    private Button FooterButton(string text, Func<Task> action)
    {
        var b = new Button { Content = text, Style = (Style)FindResource("MenuButton"), Margin = new Thickness(0, 0, 4, 0) };
        b.Click += async (_, _) => await action();
        return b;
    }

    private void ClosePanel()
    {
        _panelMode = "";
        SidePanel.Visibility = Visibility.Collapsed;
        PanelColumn.Width = new GridLength(0);
    }

    private void ClosePanel_Click(object sender, RoutedEventArgs e) => ClosePanel();

    private void PanelSearch_TextChanged(object sender, TextChangedEventArgs e) => RefreshPanel();

    private void RefreshPanel()
    {
        if (_panelMode == "") return;
        var q = PanelSearch.Text.Trim();
        PanelHint.Text = _panelMode == "bookmarks" ? "Search bookmarks" : "Search history";
        PanelHint.Visibility = q.Length == 0 ? Visibility.Visible : Visibility.Collapsed;
        if (_panelMode == "bookmarks")
        {
            // folders and bookmarks in your own order, folders open and close; searching shows matches from every folder
            PanelList.ItemTemplate = null;
            PanelList.ItemsSource = q.Length == 0
                ? BookmarkTree.Build(_bookmarks.All, new HashSet<string>(S.ExpandedFolders))
                : BookmarkTree.Search(_bookmarks.All, q);
        }
        else
        {
            PanelList.ItemTemplate = (DataTemplate)FindResource("HistoryTemplate");
            PanelList.ItemsSource = _history.Items
                .Where(h => q.Length == 0 || h.Title.Contains(q, StringComparison.OrdinalIgnoreCase) || h.Url.Contains(q, StringComparison.OrdinalIgnoreCase)).Take(300).ToList();
        }
    }

    private void PanelList_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        var item = PanelList.SelectedItem;
        if (item == null) return;
        if (item is FolderRow f)
        {
            if (!S.ExpandedFolders.Remove(f.Path)) S.ExpandedFolders.Add(f.Path);
            S.Save();
            var keep = PanelScroll();
            PanelList.SelectedIndex = -1;
            RefreshPanel();
            RestorePanelScroll(keep);
            return;
        }
        string? url = (item as MarkRow)?.Mark.Url ?? (item as Bookmark)?.Url ?? (item as HistoryEntry)?.Url;
        PanelList.SelectedIndex = -1;
        if (url != null && _current != null) _ = LoadAsync(_current, url);
    }

    private void EditBookmark_Click(object sender, RoutedEventArgs e)
    {
        if ((sender as FrameworkElement)?.Tag is Bookmark b) EditMark(b);
    }

    private void EditMark(Bookmark b)
    {
        var w = new EditBookmarkWindow(b.Title, b.Url, b.Folder, _bookmarks.Folders()) { Owner = this };
        if (w.ShowDialog() == true)
        {
            _bookmarks.Update(b, w.TitleText, w.UrlText, w.FolderText);
            RefreshPanel();
            RefreshChrome();
        }
    }

    private void DeleteBookmark_Click(object sender, RoutedEventArgs e)
    {
        if ((sender as FrameworkElement)?.Tag is not Bookmark b) return;
        _bookmarks.Remove(b);
        RefreshPanel();
        RefreshChrome();
    }

    // ------------------------------------------------------------------ bookmark folders

    private double PanelScroll()
    {
        var sv = FindChild<ScrollViewer>(PanelList);
        return sv?.VerticalOffset ?? 0;
    }

    private void RestorePanelScroll(double offset)
    {
        Dispatcher.BeginInvoke(DispatcherPriority.Loaded, new Action(() => FindChild<ScrollViewer>(PanelList)?.ScrollToVerticalOffset(offset)));
    }

    private static T? FindChild<T>(DependencyObject d) where T : DependencyObject
    {
        for (int i = 0; i < VisualTreeHelper.GetChildrenCount(d); i++)
        {
            var c = VisualTreeHelper.GetChild(d, i);
            if (c is T t) return t;
            if (FindChild<T>(c) is { } found) return found;
        }
        return null;
    }

    private void FolderOpenAll_Click(object sender, RoutedEventArgs e)
    {
        if ((sender as FrameworkElement)?.Tag is FolderRow f) OpenAll(f.Path);
    }

    private void FolderRename_Click(object sender, RoutedEventArgs e)
    {
        if ((sender as FrameworkElement)?.Tag is not FolderRow f) return;
        var name = Prompt("Rename folder", "Folder name", f.Name);
        if (string.IsNullOrWhiteSpace(name)) return;
        var parent = f.Path.Contains('/') ? f.Path.Substring(0, f.Path.LastIndexOf('/')) : "";
        var to = BookmarkStore.JoinFolder(parent, name);
        _bookmarks.RenameFolder(f.Path, name);
        // keep it (and its open subfolders) open under the new name
        S.ExpandedFolders = S.ExpandedFolders.Select(x => x == f.Path || x.StartsWith(f.Path + "/") ? to + x.Substring(f.Path.Length) : x).ToList();
        S.Save();
        RefreshPanel();
        RefreshBar();
    }

    private void FolderDelete_Click(object sender, RoutedEventArgs e)
    {
        if ((sender as FrameworkElement)?.Tag is not FolderRow f) return;
        var n = _bookmarks.Under(f.Path).Count;
        if (MessageBox.Show(this, $"Delete the folder “{f.Name}” and the {n} bookmark{(n == 1 ? "" : "s")} in it?", "Delete folder",
                MessageBoxButton.OKCancel, MessageBoxImage.Warning, MessageBoxResult.Cancel) != MessageBoxResult.OK) return;
        _bookmarks.DeleteFolder(f.Path);
        RefreshPanel();
        RefreshBar();
        RefreshChrome();
    }

    /// <summary>A small one-line question box.</summary>
    private string? Prompt(string title, string label, string value)
    {
        var box = new TextBox { Text = value, Style = (Style)FindResource("FieldBox"), Margin = new Thickness(0, 4, 0, 0) };
        var ok = new Button { Content = "Save", Style = (Style)FindResource("PillButton"), IsDefault = true, Margin = new Thickness(8, 0, 0, 0) };
        var cancel = new Button { Content = "Cancel", Style = (Style)FindResource("PillButton"), IsCancel = true };
        var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 16, 0, 0) };
        buttons.Children.Add(cancel);
        buttons.Children.Add(ok);
        var panel = new StackPanel { Margin = new Thickness(22, 18, 22, 20) };
        panel.Children.Add(new TextBlock { Text = label, Style = (Style)FindResource("BodyText") });
        panel.Children.Add(box);
        panel.Children.Add(buttons);
        var w = new Window
        {
            Title = title, Owner = this, Width = 400, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, ShowInTaskbar = false, Content = panel
        };
        w.SetResourceReference(BackgroundProperty, "BgBrush");
        w.SetResourceReference(ForegroundProperty, "TextBrush");
        ok.Click += (_, _) => w.DialogResult = true;
        w.Loaded += (_, _) =>
        {
            box.Focus();
            box.SelectAll();
        };
        return w.ShowDialog() == true ? box.Text.Trim() : null;
    }

    private void DeleteHistory_Click(object sender, RoutedEventArgs e)
    {
        if ((sender as FrameworkElement)?.Tag is not HistoryEntry h) return;
        _history.Remove(h);
        RefreshPanel();
    }

    private void ExportBookmarks()
    {
        var dlg = new SaveFileDialog { Filter = "Bookmarks file (*.html)|*.html", FileName = "hush-bookmarks.html", Title = "Export bookmarks" };
        if (dlg.ShowDialog(this) != true) return;
        try
        {
            File.WriteAllText(dlg.FileName, BookmarkStore.ToNetscape(_bookmarks.All));
            Toast("Bookmarks exported");
        }
        catch
        {
            Toast("Could not save the file");
        }
    }

    // ------------------------------------------------------------------ bookmarks bar

    /// <summary>Bookmarks with no folder in their own order, plus one entry per folder (where its first bookmark is).</summary>
    private List<BarItem> BarItemsNow()
    {
        var list = new List<BarItem>();
        var seen = new HashSet<string>();
        foreach (var b in _bookmarks.All)
        {
            if (b.Deleted) continue;
            if (b.Folder.Length == 0) list.Add(new BarItem(b, null));
            else if (BookmarkStore.ChildOf("", b.Folder) is { } top && seen.Add(top)) list.Add(new BarItem(null, top));
        }
        return list;
    }

    private List<Bookmark> InFolder(string folder) => _bookmarks.All.Where(b => !b.Deleted && b.Folder == folder).ToList();

    private void RefreshBar()
    {
        BookmarksBar.Visibility = S.ShowBookmarksBar && !_fullscreen ? Visibility.Visible : Visibility.Collapsed;
        BarMenuText.Text = S.ShowBookmarksBar ? "Hide bookmarks bar" : "Show bookmarks bar";
        _barItems = BarItemsNow();
        BarPanel.Children.Clear();
        foreach (var it in _barItems) BarPanel.Children.Add(MakeBarButton(it));
        BarEmpty.Visibility = _barItems.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
        LayoutBar();
        if (_current?.IsHome == true) RefreshChrome();
    }

    private void BarHost_SizeChanged(object sender, SizeChangedEventArgs e) => LayoutBar();

    /// <summary>Shows as many chips as fit; the rest go behind the ⋯ button.</summary>
    private void LayoutBar()
    {
        _barOverflow.Clear();
        double avail = BarHost.ActualWidth;
        if (avail <= 0) return;
        var widths = new List<double>();
        foreach (UIElement c in BarPanel.Children)
        {
            c.Visibility = Visibility.Visible;
            c.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
            widths.Add(c.DesiredSize.Width);
        }
        double total = widths.Sum();
        double limit = total <= avail ? avail : avail - 34;
        double used = 0;
        for (int i = 0; i < BarPanel.Children.Count; i++)
        {
            used += widths[i];
            if (used > limit)
            {
                BarPanel.Children[i].Visibility = Visibility.Collapsed;
                _barOverflow.Add(_barItems[i]);
            }
        }
        BarMore.Visibility = _barOverflow.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    private static readonly FontFamily IconFont = new("Segoe Fluent Icons, Segoe MDL2 Assets");

    private Button MakeBarButton(BarItem it)
    {
        var row = new StackPanel { Orientation = Orientation.Horizontal };
        if (it.Mark is { } m)
        {
            var badge = new Border { Width = 18, Height = 18, CornerRadius = new CornerRadius(9), Margin = new Thickness(0, 0, 6, 0) };
            badge.SetResourceReference(Border.BackgroundProperty, "AccentSoftBrush");
            var letter = new TextBlock { Text = m.Initial, FontSize = 10, FontWeight = FontWeights.SemiBold, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
            letter.SetResourceReference(TextBlock.ForegroundProperty, "AccentBrush");
            badge.Child = letter;
            row.Children.Add(badge);
            row.Children.Add(new TextBlock { Text = m.Title, MaxWidth = 150, TextTrimming = TextTrimming.CharacterEllipsis, VerticalAlignment = VerticalAlignment.Center });
        }
        else
        {
            var glyph = new TextBlock { Text = "\uE8B7", FontFamily = IconFont, FontSize = 13, Margin = new Thickness(2, 0, 6, 0), VerticalAlignment = VerticalAlignment.Center };
            glyph.SetResourceReference(TextBlock.ForegroundProperty, "AccentBrush");
            row.Children.Add(glyph);
            row.Children.Add(new TextBlock { Text = it.Folder, MaxWidth = 150, TextTrimming = TextTrimming.CharacterEllipsis, VerticalAlignment = VerticalAlignment.Center });
        }
        var b = new Button { Style = (Style)FindResource("BarButton"), Content = row, Tag = it };
        if (it.Mark is { } mark)
        {
            b.ToolTip = mark.Title + "\n" + mark.Url;
            b.Click += (_, _) => OpenMark(mark, (Keyboard.Modifiers & ModifierKeys.Control) != 0);
            b.PreviewMouseUp += (_, e) =>
            {
                if (e.ChangedButton != MouseButton.Middle) return;
                OpenMark(mark, true);
                e.Handled = true;
            };
            b.ContextMenu = MarkMenu(mark);
        }
        else
        {
            var folder = it.Folder!;
            b.ToolTip = folder;
            b.Click += (_, _) => ShowFolderMenu(b, folder);
            var cm = new ContextMenu();
            cm.Items.Add(MenuEntry($"Open all {InFolder(folder).Count} in new tabs", () => OpenAll(folder)));
            b.ContextMenu = cm;
        }
        return b;
    }

    private MenuItem MenuEntry(string text, Action action, string? sub = null)
    {
        object header = text;
        if (sub != null)
        {
            var sp = new StackPanel();
            sp.Children.Add(new TextBlock { Text = text, TextTrimming = TextTrimming.CharacterEllipsis });
            var st = new TextBlock { Text = sub, FontSize = 11.5, TextTrimming = TextTrimming.CharacterEllipsis };
            st.SetResourceReference(TextBlock.ForegroundProperty, "MutedBrush");
            sp.Children.Add(st);
            header = sp;
        }
        var mi = new MenuItem { Header = header };
        mi.Click += (_, _) => action();
        return mi;
    }

    private ContextMenu MarkMenu(Bookmark m)
    {
        var cm = new ContextMenu();
        cm.Items.Add(MenuEntry("Open", () => OpenMark(m, false)));
        cm.Items.Add(MenuEntry("Open in new tab", () => OpenMark(m, true)));
        cm.Items.Add(new Separator());
        cm.Items.Add(MenuEntry("Edit…", () => EditMark(m)));
        cm.Items.Add(MenuEntry("Delete", () =>
        {
            _bookmarks.Remove(m);
            RefreshChrome();
            if (_panelMode == "bookmarks") RefreshPanel();
        }));
        return cm;
    }

    private void OpenMark(Bookmark m, bool newTab)
    {
        if (newTab || _current == null) NewTab(m.Url, _current, select: _current == null);
        else _ = LoadAsync(_current, m.Url);
    }

    private void OpenAll(string folder)
    {
        bool first = true;
        foreach (var m in InFolder(folder))
        {
            NewTab(m.Url, null, select: first);
            first = false;
        }
    }

    private void ShowFolderMenu(UIElement target, string folder)
    {
        var cm = new ContextMenu { PlacementTarget = target, Placement = System.Windows.Controls.Primitives.PlacementMode.Bottom };
        var marks = InFolder(folder);
        // a subfolder opens in the same place; "‹ back" returns to its parent
        if (folder.Contains('/'))
        {
            var parent = folder.Substring(0, folder.LastIndexOf('/'));
            cm.Items.Add(MenuEntry("‹  " + BookmarkStore.LastSegment(parent), () => Dispatcher.BeginInvoke(new Action(() => ShowFolderMenu(target, parent)))));
            cm.Items.Add(new Separator());
        }
        var seenSub = new HashSet<string>();
        foreach (var b in _bookmarks.All)
        {
            if (b.Deleted || BookmarkStore.ChildOf(folder, b.Folder) is not { } sub || !seenSub.Add(sub)) continue;
            var path = sub;
            cm.Items.Add(MenuEntry("▸  " + BookmarkStore.LastSegment(sub), () => Dispatcher.BeginInvoke(new Action(() => ShowFolderMenu(target, path))),
                $"{_bookmarks.Under(sub).Count} bookmarks"));
        }
        if (seenSub.Count > 0 && marks.Count > 0) cm.Items.Add(new Separator());
        foreach (var m in marks)
        {
            var mi = MenuEntry(m.Title, () => OpenMark(m, (Keyboard.Modifiers & ModifierKeys.Control) != 0), UrlUtil.DisplayHost(m.Url));
            mi.PreviewMouseUp += (_, e) =>
            {
                if (e.ChangedButton != MouseButton.Middle) return;
                cm.IsOpen = false;
                OpenMark(m, true);
                e.Handled = true;
            };
            mi.ContextMenu = MarkMenu(m);
            cm.Items.Add(mi);
        }
        if (marks.Count > 1)
        {
            cm.Items.Add(new Separator());
            cm.Items.Add(MenuEntry($"Open all {marks.Count} in new tabs", () => OpenAll(folder)));
        }
        cm.IsOpen = true;
    }

    private void BarMore_Click(object sender, RoutedEventArgs e)
    {
        var cm = new ContextMenu { PlacementTarget = BarMore, Placement = System.Windows.Controls.Primitives.PlacementMode.Bottom };
        foreach (var it in _barOverflow)
        {
            if (it.Mark is { } m) cm.Items.Add(MenuEntry(m.Title, () => OpenMark(m, (Keyboard.Modifiers & ModifierKeys.Control) != 0), UrlUtil.DisplayHost(m.Url)));
            else
            {
                var f = it.Folder!;
                cm.Items.Add(MenuEntry("▸  " + f, () => Dispatcher.BeginInvoke(new Action(() => ShowFolderMenu(BarMore, f))), $"{InFolder(f).Count} bookmarks"));
            }
        }
        cm.IsOpen = true;
    }

    public void SetBarVisible(bool on)
    {
        S.ShowBookmarksBar = on;
        S.Save();
        RefreshBar();
    }

    private void ToggleBar() => SetBarVisible(!S.ShowBookmarksBar);

    private void MenuBar_Click(object sender, RoutedEventArgs e)
    {
        MenuPopup.IsOpen = false;
        ToggleBar();
    }

    private void MenuImport_Click(object sender, RoutedEventArgs e)
    {
        MenuPopup.IsOpen = false;
        ShowImport(this);
    }

    private void BarImport_Click(object sender, RoutedEventArgs e) => ShowImport(this);

    public void ShowImport(Window owner)
    {
        var w = new ImportWindow(items => _bookmarks.Import(items)) { Owner = owner };
        w.ShowDialog();
        if (w.Imported > 0)
        {
            if (!S.ShowBookmarksBar && _barItems.Count == 0) SetBarVisible(true);
            Toast($"Imported {w.Imported:N0} bookmarks");
        }
        RefreshBar();
        RefreshChrome();
        if (_panelMode == "bookmarks") RefreshPanel();
    }

    // ------------------------------------------------------------------ links from other apps

    /// <summary>Another copy of Hush was started (a link clicked in another app): open it here instead.</summary>
    public void OpenFromOutside(string url)
    {
        if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
        Show();
        Activate();
        Topmost = true;
        Topmost = false;
        if (!url.StartsWith("http", StringComparison.OrdinalIgnoreCase)) return;
        if (_env == null) _openQueue.Add(url);
        else NewTab(url);
    }

    // ------------------------------------------------------------------ keyboard and full screen

    private void Window_PreviewKeyDown(object sender, KeyEventArgs e)
    {
        var key = e.Key == Key.System ? e.SystemKey : e.Key;
        if (HandleShortcut(key, Keyboard.Modifiers)) e.Handled = true;
    }

    private bool HandleShortcut(Key key, ModifierKeys mods)
    {
        bool ctrl = (mods & ModifierKeys.Control) != 0;
        bool shift = (mods & ModifierKeys.Shift) != 0;
        bool alt = (mods & ModifierKeys.Alt) != 0;
        if (ctrl && !alt)
        {
            switch (key)
            {
                case Key.T: NewTabAndFocusAddress(); return true;
                case Key.W: if (_current != null) CloseTab(_current); return true;
                case Key.L: AddressBox.Focus(); return true;
                case Key.D: ToggleBookmark(); return true;
                case Key.B when shift: ToggleBar(); return true;
                case Key.B: OpenPanel("bookmarks"); return true;
                case Key.H: OpenPanel("history"); return true;
                case Key.R: ReloadOrStop(); return true;
                case Key.S when shift: _ = SavePdfAsync(); return true;
                case Key.Tab: CycleTab(shift ? -1 : 1); return true;
                case Key.Delete when shift: _ = FireAsync(); return true;
                case Key.N when shift: NewPrivateTab(); return true;
                case Key.P when shift: _ = PictureInPictureAsync(); return true;
                case Key.X when shift: _ = StartPickerAsync(); return true;
                case Key.P: ShowPrint(); return true;
            }
        }
        else if (alt && !ctrl)
        {
            if (key == Key.Left) { GoBack(); return true; }
            if (key == Key.Home) { GoHome(); return true; }
            if (key == Key.Right) { Forward_Click(this, new RoutedEventArgs()); return true; }
        }
        else if (key == Key.F5)
        {
            ReloadOrStop();
            return true;
        }
        else if (key == Key.F9)
        {
            _ = ToggleReaderAsync();
            return true;
        }
        else if (key == Key.Escape && _mini)
        {
            _ = ExitMiniAsync();
            return true;
        }
        else if (key == Key.F11)
        {
            SetFullscreen(!_fullscreen, true);
            return true;
        }
        return false;
    }

    private void CycleTab(int dir)
    {
        if (_tabs.Count < 2 || _current == null) return;
        int i = (_tabs.IndexOf(_current) + dir + _tabs.Count) % _tabs.Count;
        SelectTab(_tabs[i]);
    }

    private void SetFullscreen(bool on, bool manual)
    {
        if (on == _fullscreen) return;
        if (!on && _manualFullscreen != manual && _manualFullscreen) return;
        _fullscreen = on;
        if (on)
        {
            _manualFullscreen = manual;
            _prevState = WindowState;
            _prevStyle = WindowStyle;
            _prevResize = ResizeMode;
            TabBar.Visibility = Visibility.Collapsed;
            ToolBar.Visibility = Visibility.Collapsed;
            BookmarksBar.Visibility = Visibility.Collapsed;
            WindowState = WindowState.Normal;
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.NoResize;
            WindowState = WindowState.Maximized;
        }
        else
        {
            TabBar.Visibility = Visibility.Visible;
            ToolBar.Visibility = Visibility.Visible;
            BookmarksBar.Visibility = S.ShowBookmarksBar ? Visibility.Visible : Visibility.Collapsed;
            WindowStyle = _prevStyle;
            ResizeMode = _prevResize;
            WindowState = _prevState;
            _manualFullscreen = false;
            _current?.View?.Focus();
        }
    }

    // ------------------------------------------------------------------ generated pages

    private const string PageTemplate = """
<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><title>@@TITLE@@</title>
<style>
:root{color-scheme:light dark;--bg:#f7f6f3;--fg:#1c1d1f;--mut:#6b6e72;--acc:#1e6f63;--line:#d6d3cc}
@media(prefers-color-scheme:dark){:root{--bg:#17191b;--fg:#e8e9ea;--mut:#9aa0a6;--acc:#63c5b2;--line:#3a3f44}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center}
main{max-width:30rem;padding:2rem}
h1{font-size:1.4rem;font-weight:600;margin:0 0 .6rem}
p{color:var(--mut);margin:.4rem 0}
code{color:var(--fg);word-break:break-all}
.row{margin-top:1.4rem;display:flex;gap:.7rem;flex-wrap:wrap}
button{font:inherit;cursor:pointer;padding:.65rem 1.1rem;border-radius:999px;border:1px solid var(--line);background:none;color:var(--fg)}
button.p{background:var(--acc);border-color:var(--acc);color:var(--bg)}
</style></head><body><main>@@BODY@@</main>
<script>const U=@@URL@@;function send(k){window.chrome.webview.postMessage(k+':'+U)}</script>
</body></html>
""";

    private static string H(string s) => WebUtility.HtmlEncode(s);

    private static string Short(string u) => u.Length > 160 ? u.Substring(0, 157) + "…" : u;

    private void ShowSiteLog()
    {
        var w = new SiteLogWindow { Owner = this };
        w.Show();
    }

    private void MenuLog_Click(object sender, RoutedEventArgs e)
    {
        MenuPopup.IsOpen = false;
        ShowSiteLog();
    }

    private void ShieldLog_Click(object sender, RoutedEventArgs e)
    {
        ShieldPopup.IsOpen = false;
        ShowSiteLog();
    }

    private static string Page(string title, string body, string url) =>
        PageTemplate.Replace("@@TITLE@@", H(title)).Replace("@@BODY@@", body).Replace("@@URL@@", JsonSerializer.Serialize(url));

    private static string BlockedHtml(string url) => Page("Blocked by Hush",
        "<h1>Hush blocked this page</h1><p><code>" + H(UrlUtil.Host(url) ?? url) + "</code> is on the list of ad, tracking, malware or phishing domains.</p>" +
        "<div class=\"row\"><button class=\"p\" onclick=\"send('bypass')\">Continue anyway</button></div>", url);

    private static string ErrorHtml(string url, string reason) => Page("Can't open page",
        "<h1>Can't open this page</h1><p><code>" + H(UrlUtil.DisplayHost(url)) + "</code></p><p>" + H(reason) + "</p>" +
        "<div class=\"row\"><button class=\"p\" onclick=\"send('retry')\">Try again</button></div>", url);

    private string HttpsFailedHtml(string failing, string original) => Page("No secure connection",
        "<h1>No secure connection</h1><p><code>" + H(UrlUtil.DisplayHost(failing)) + "</code> does not offer a secure (https) connection.</p>" +
        "<p>You can still open the plain http version, but anyone on the network can read and change what you send and receive.</p>" +
        "<div class=\"row\"><button class=\"p\" onclick=\"send('retry')\">Try again</button>" +
        "<button onclick=\"window.chrome.webview.postMessage('http:' + " + JsonSerializer.Serialize(original) + ")\">Open insecure version</button></div>", failing);
}
