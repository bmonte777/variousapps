using System.Text.Json;
using System.Text.Json.Serialization;

namespace Hush;

/// <summary>Everything Hush remembers about its settings. Lives only in %LocalAppData%\Hush.</summary>
public class Settings
{
    public string Engine { get; set; } = "duckduckgo";
    public bool BlockTrackers { get; set; } = true;
    public bool HttpsOnly { get; set; } = true;
    public bool StripParams { get; set; } = true;
    public string Theme { get; set; } = "system"; // system | day | night
    public bool ClearOnExit { get; set; }
    public bool ShowBookmarksBar { get; set; } = true;
    public string GistToken { get; set; } = "";
    public string GistId { get; set; } = "";
    public string LastSync { get; set; } = "";
    public long BlockedTotal { get; set; }
    public string BlocklistInfo { get; set; } = "";
    public List<string> AllowSites { get; set; } = new();
    public List<string> Session { get; set; } = new();
    public int SessionIndex { get; set; }

    // Hiding and cookie banners
    public bool HideAds { get; set; } = true;
    public bool RejectCookies { get; set; } = true;
    /// <summary>Elements you hid with the element blocker, per site.</summary>
    public Dictionary<string, List<string>> HiddenElements { get; set; } = new();
    /// <summary>Bookmark folders left open in the bookmarks panel.</summary>
    public List<string> ExpandedFolders { get; set; } = new();

    // Tabs
    public int SleepMinutes { get; set; } = 10; // 0 = never

    // Reader view
    public int ReaderSize { get; set; } = 19;
    public string ReaderFont { get; set; } = "serif";
    public string ReaderTheme { get; set; } = "auto";

    /// <summary>The sync passphrase, encrypted with your Windows account (DPAPI) so it is useless off this PC.</summary>
    public string SyncPassProtected { get; set; } = "";

    [JsonIgnore]
    public string SyncPassphrase
    {
        get
        {
            if (SyncPassProtected.Length == 0) return "";
            try
            {
                var raw = System.Security.Cryptography.ProtectedData.Unprotect(Convert.FromBase64String(SyncPassProtected), null, System.Security.Cryptography.DataProtectionScope.CurrentUser);
                return System.Text.Encoding.UTF8.GetString(raw);
            }
            catch
            {
                return "";
            }
        }
        set
        {
            SyncPassProtected = string.IsNullOrEmpty(value) ? "" : Convert.ToBase64String(
                System.Security.Cryptography.ProtectedData.Protect(System.Text.Encoding.UTF8.GetBytes(value), null, System.Security.Cryptography.DataProtectionScope.CurrentUser));
        }
    }

    [JsonIgnore]
    public static string Dir { get; } = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Hush");

    public bool IsAllowed(string? host) => host != null && AllowSites.Contains(host);

    public void SetAllowed(string host, bool allowed)
    {
        AllowSites.Remove(host);
        if (allowed) AllowSites.Add(host);
        Save();
    }

    private static string FilePath => Path.Combine(Dir, "settings.json");

    public static Settings Load()
    {
        try
        {
            Directory.CreateDirectory(Dir);
            if (File.Exists(FilePath))
                return JsonSerializer.Deserialize<Settings>(File.ReadAllText(FilePath)) ?? new Settings();
        }
        catch
        {
        }
        return new Settings();
    }

    public void Save()
    {
        try
        {
            Directory.CreateDirectory(Dir);
            var tmp = FilePath + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(this, new JsonSerializerOptions { WriteIndented = true }));
            File.Move(tmp, FilePath, true);
        }
        catch
        {
        }
    }
}
