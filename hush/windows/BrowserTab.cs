using System.ComponentModel;
using System.Runtime.CompilerServices;
using Microsoft.Web.WebView2.Wpf;

namespace Hush;

public class BrowserTab : INotifyPropertyChanged
{
    public event PropertyChangedEventHandler? PropertyChanged;

    private string _title = "New tab";
    private string _url = "";
    private bool _loading;
    private bool _canBack;
    private bool _canForward;
    private bool _secure = true;
    private int _blocked;
    private bool _isHome = true;
    private double _tabWidth = 200;
    private bool _sleeping;

    public string Title { get => _title; set => Set(ref _title, string.IsNullOrWhiteSpace(value) ? "New tab" : value); }
    public string Url { get => _url; set => Set(ref _url, value); }
    public bool Loading { get => _loading; set => Set(ref _loading, value); }
    public bool CanBack { get => _canBack; set => Set(ref _canBack, value); }
    public bool CanForward { get => _canForward; set => Set(ref _canForward, value); }
    public bool Secure { get => _secure; set => Set(ref _secure, value); }
    public int BlockedCount { get => _blocked; set => Set(ref _blocked, value); }
    public bool IsHome { get => _isHome; set => Set(ref _isHome, value); }

    public double TabWidth { get => _tabWidth; set => Set(ref _tabWidth, value); }
    /// <summary>Frozen to save memory and battery; wakes when you open it.</summary>
    public bool Sleeping { get => _sleeping; set => Set(ref _sleeping, value); }
    /// <summary>Private tab: own cookies and storage (wiped when the last private tab closes), no history, no session.</summary>
    public bool Private { get; init; }
    public DateTime LastActive { get; set; } = DateTime.Now;
    /// <summary>When reader view is showing: the page it was made from.</summary>
    public string? ReaderOf { get; set; }
    /// <summary>Secret for the element picker's messages, so a page can't fake them.</summary>
    public string? PickToken { get; set; }

    public string? Host { get; set; }
    public string? ErrorUrl { get; set; }
    public BrowserTab? Parent { get; set; }
    public string? PendingUrl { get; set; }
    /// <summary>Domains blocked on the page now showing (for the shield and the site log).</summary>
    public HashSet<string> BlockedHosts { get; } = new();
    public WebView2? View { get; set; }
    public Task<WebView2>? InitTask { get; set; }

    private void Set<T>(ref T field, T value, [CallerMemberName] string? name = null)
    {
        if (EqualityComparer<T>.Default.Equals(field, value)) return;
        field = value;
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(name));
    }
}
