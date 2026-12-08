using System.Net.Http;

namespace Hush;

/// <summary>
/// Domain blocklist (ads, trackers, telemetry, malware, phishing). 230 000 domains are kept as sorted
/// 64-bit hashes, about 2 MB of memory, and a lookup is a handful of binary searches.
/// </summary>
public class Blocker
{
    public const string ListUrl = "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/pro-onlydomains.txt";

    private ulong[] _hashes = Array.Empty<ulong>();
    public int Count => _hashes.Length;

    private static string UserFile => Path.Combine(Settings.Dir, "blocklist.txt");

    public Task LoadAsync() => Task.Run(() =>
    {
        try
        {
            string path = File.Exists(UserFile) && new FileInfo(UserFile).Length > 100_000
                ? UserFile
                : Path.Combine(AppContext.BaseDirectory, "blocklist.txt");
            if (File.Exists(path)) _hashes = Parse(File.ReadLines(path));
        }
        catch
        {
            _hashes = Array.Empty<ulong>();
        }
    });

    private static ulong[] Parse(IEnumerable<string> lines)
    {
        var list = new List<ulong>(240_000);
        foreach (var raw in lines)
        {
            var line = raw.Trim();
            if (line.Length == 0 || line[0] == '#' || line[0] == '!') continue;
            var d = line.Substring(line.LastIndexOfAny(new[] { ' ', '\t' }) + 1).ToLowerInvariant();
            if (d.StartsWith("*.")) d = d.Substring(2);
            if (d.Length == 0 || d.Contains('/') || d == "localhost" || !d.Contains('.')) continue;
            list.Add(UrlUtil.Fnv64(d));
        }
        var arr = list.ToArray();
        Array.Sort(arr);
        return arr;
    }

    public bool IsBlocked(string host)
    {
        var arr = _hashes;
        if (arr.Length == 0) return false;
        int i = 0;
        while (true)
        {
            if (Array.BinarySearch(arr, UrlUtil.Fnv64(host, i)) >= 0) return true;
            int dot = host.IndexOf('.', i);
            if (dot < 0 || host.IndexOf('.', dot + 1) < 0) break;
            i = dot + 1;
        }
        return false;
    }

    /// <summary>Downloads the newest list (public, from GitHub) and swaps it in.</summary>
    public async Task<string> UpdateAsync()
    {
        using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(90) };
        http.DefaultRequestHeaders.UserAgent.ParseAdd("Hush");
        var text = await http.GetStringAsync(ListUrl);
        var parsed = await Task.Run(() => Parse(text.Split('\n')));
        if (parsed.Length < 50_000) throw new IOException("The downloaded list looks incomplete");
        Directory.CreateDirectory(Settings.Dir);
        await File.WriteAllTextAsync(UserFile, text);
        _hashes = parsed;
        return $"Blocklist updated: {parsed.Length:N0} domains";
    }
}
