using System.Collections.ObjectModel;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Hush;

public class Bookmark
{
    [JsonPropertyName("id")] public string Id { get; set; } = Guid.NewGuid().ToString();
    [JsonPropertyName("title")] public string Title { get; set; } = "";
    [JsonPropertyName("url")] public string Url { get; set; } = "";
    [JsonPropertyName("folder")] public string Folder { get; set; } = "";
    [JsonPropertyName("updated")] public long Updated { get; set; }
    [JsonPropertyName("deleted")] public bool Deleted { get; set; }

    [JsonIgnore] public string Host => UrlUtil.DisplayHost(Url);
    [JsonIgnore] public string Initial => Title.Length > 0 ? Title.Substring(0, 1).ToUpperInvariant() : "•";
}

public class BookmarkFile
{
    [JsonPropertyName("version")] public int Version { get; set; } = 1;
    [JsonPropertyName("bookmarks")] public List<Bookmark> Bookmarks { get; set; } = new();
}

public class BookmarkStore
{
    private readonly string _file;
    private static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    /// <summary>Includes deleted entries (tombstones) so deletions sync to the other devices.</summary>
    public List<Bookmark> All { get; private set; } = new();
    public event Action? Changed;

    public BookmarkStore(string file)
    {
        _file = file;
        try
        {
            if (File.Exists(file)) All = Parse(File.ReadAllText(file));
        }
        catch
        {
        }
    }

    public List<Bookmark> Visible() => All.Where(b => !b.Deleted).OrderBy(b => b.Title, StringComparer.CurrentCultureIgnoreCase).ToList();
    public Bookmark? FindByUrl(string url) => All.FirstOrDefault(b => !b.Deleted && UrlUtil.SameUrl(b.Url, url));
    public List<string> Folders() => All.Where(b => !b.Deleted && b.Folder.Length > 0).Select(b => b.Folder).Distinct().OrderBy(f => f).ToList();

    public Bookmark Add(string title, string url, string folder = "")
    {
        var b = new Bookmark { Title = string.IsNullOrWhiteSpace(title) ? UrlUtil.DisplayHost(url) : title, Url = url, Folder = folder, Updated = Now() };
        All.Add(b);
        Save();
        return b;
    }

    public void Update(Bookmark b, string title, string url, string folder)
    {
        b.Title = title;
        b.Url = url;
        b.Folder = NormalizeFolder(folder);
        b.Updated = Now();
        Save();
    }

    public void Remove(Bookmark b)
    {
        b.Deleted = true;
        b.Updated = Now();
        Save();
    }

    public void ReplaceAll(List<Bookmark> list)
    {
        All = list;
        Save();
    }

    public int Import(IEnumerable<(string Title, string Url, string Folder)> items)
    {
        int n = 0;
        bool changed = false;
        foreach (var (title, url, folder) in items)
        {
            if (string.IsNullOrWhiteSpace(url)) continue;
            var have = FindByUrl(url);
            if (have != null)
            {
                // imported before with only the innermost folder name: give it its full path now
                if (have.Folder.Length > 0 && folder != have.Folder && folder.EndsWith("/" + have.Folder))
                {
                    have.Folder = folder;
                    have.Updated = Now();
                    changed = true;
                }
                continue;
            }
            All.Add(new Bookmark { Title = string.IsNullOrWhiteSpace(title) ? UrlUtil.DisplayHost(url) : title, Url = url, Folder = folder, Updated = Now() });
            n++;
        }
        if (n > 0 || changed) Save();
        return n;
    }

    // ------------------------------------------------------------------ folders ("Travel/Portugal")

    public static string JoinFolder(string parent, string name)
    {
        name = name.Replace('/', '\u2215').Trim();
        if (name.Length == 0) return parent;
        return parent.Length == 0 ? name : parent + "/" + name;
    }

    /// <summary>"Travel / Portugal " → "Travel/Portugal".</summary>
    public static string NormalizeFolder(string folder) =>
        string.Join("/", folder.Split('/').Select(x => x.Trim()).Where(x => x.Length > 0));

    public static string LastSegment(string path) => path.Contains('/') ? path.Substring(path.LastIndexOf('/') + 1) : path;

    public static bool IsUnder(string path, string folder) => path.Length == 0 ? folder.Length > 0 : folder.StartsWith(path + "/");

    /// <summary>The direct subfolder of <paramref name="path"/> that <paramref name="folder"/> lives in, or null.</summary>
    public static string? ChildOf(string path, string folder)
    {
        if (!IsUnder(path, folder)) return null;
        var rest = path.Length == 0 ? folder : folder.Substring(path.Length + 1);
        var cut = rest.IndexOf('/');
        return JoinRaw(path, cut < 0 ? rest : rest.Substring(0, cut));
    }

    private static string JoinRaw(string parent, string name) => parent.Length == 0 ? name : parent + "/" + name;

    /// <summary>Bookmarks in this folder and all its subfolders.</summary>
    public List<Bookmark> Under(string path) => All.Where(b => !b.Deleted && (b.Folder == path || IsUnder(path, b.Folder))).ToList();

    public void RenameFolder(string path, string newName)
    {
        var parent = path.Contains('/') ? path.Substring(0, path.LastIndexOf('/')) : "";
        var to = JoinFolder(parent, newName);
        if (to == path || to.Length == 0) return;
        foreach (var b in Under(path))
        {
            b.Folder = to + b.Folder.Substring(path.Length);
            b.Updated = Now();
        }
        Save();
    }

    public void DeleteFolder(string path)
    {
        foreach (var b in Under(path))
        {
            b.Deleted = true;
            b.Updated = Now();
        }
        Save();
    }

    private void Save()
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_file)!);
            var tmp = _file + ".tmp";
            File.WriteAllText(tmp, ToJson(All));
            File.Move(tmp, _file, true);
        }
        catch
        {
        }
        Changed?.Invoke();
    }

    // ---- JSON (same format as the Android app, so both can share one sync gist)

    public static string ToJson(List<Bookmark> list) => JsonSerializer.Serialize(new BookmarkFile { Bookmarks = list });

    public static List<Bookmark> Parse(string text) => JsonSerializer.Deserialize<BookmarkFile>(text)?.Bookmarks ?? new List<Bookmark>();

    /// <summary>Newest change wins, per bookmark. Deletions older than 90 days are forgotten.</summary>
    public static List<Bookmark> Merge(List<Bookmark> local, List<Bookmark> remote)
    {
        var map = new Dictionary<string, Bookmark>();
        foreach (var b in remote) map[b.Id] = b;
        foreach (var b in local)
            if (!map.TryGetValue(b.Id, out var r) || b.Updated >= r.Updated) map[b.Id] = b;
        long cutoff = Now() - 90L * 24 * 3600 * 1000;
        // keep the order (this device first, then new ones from the others) so the bookmarks bar stays put
        return local.Select(b => b.Id).Concat(remote.Select(b => b.Id)).Distinct()
            .Select(id => map[id]).Where(b => !(b.Deleted && b.Updated < cutoff)).ToList();
    }

    public static string Canonical(List<Bookmark> list) =>
        string.Join("|", list.OrderBy(b => b.Id, StringComparer.Ordinal).Select(b => $"{b.Id},{b.Updated},{b.Deleted.ToString().ToLowerInvariant()}"));

    // ---- bookmarks.html (Netscape format, the one Chrome, Edge and Firefox export)

    private static string Esc(string s) => WebUtility.HtmlEncode(s);

    public static string ToNetscape(List<Bookmark> list)
    {
        var sb = new StringBuilder();
        sb.Append("<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n");
        var live = list.Where(b => !b.Deleted).ToList();
        // everything goes inside the toolbar folder, so other browsers put it on their bookmarks bar too
        sb.Append("    <DT><H3 PERSONAL_TOOLBAR_FOLDER=\"true\">Bookmarks bar</H3>\n    <DL><p>\n");
        void Level(string path, string pad)
        {
            var seen = new HashSet<string>();
            foreach (var b in live)
            {
                if (b.Folder == path)
                    sb.Append($"{pad}<DT><A HREF=\"{Esc(b.Url)}\" ADD_DATE=\"{b.Updated / 1000}\">{Esc(b.Title)}</A>\n");
                else if (ChildOf(path, b.Folder) is { } child && seen.Add(child))
                {
                    sb.Append($"{pad}<DT><H3>{Esc(LastSegment(child))}</H3>\n{pad}<DL><p>\n");
                    Level(child, pad + "    ");
                    sb.Append($"{pad}</DL><p>\n");
                }
            }
        }
        Level("", "        ");
        sb.Append("    </DL><p>\n");
        sb.Append("</DL><p>\n");
        return sb.ToString();
    }

    private static readonly Regex NetscapeToken = new(
        "<H3[^>]*>(.*?)</H3>|<A\\s[^>]*?HREF=\"([^\"]*)\"[^>]*>(.*?)</A>|<DL[^>]*>|</DL>",
        RegexOptions.IgnoreCase | RegexOptions.Singleline);

    private static string StripTags(string s) => WebUtility.HtmlDecode(Regex.Replace(s, "<[^>]*>", "")).Trim();

    /// <summary>Chrome, Edge, Brave, Vivaldi and Opera keep bookmarks in a JSON file called "Bookmarks".</summary>
    public static List<(string Title, string Url, string Folder)> ParseChromeJson(string json)
    {
        var result = new List<(string, string, string)>();
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("roots", out var roots)) return result;

        void Walk(JsonElement node, string folder)
        {
            if (!node.TryGetProperty("children", out var children) || children.ValueKind != JsonValueKind.Array) return;
            foreach (var c in children.EnumerateArray())
            {
                var type = c.TryGetProperty("type", out var t) ? t.GetString() : null;
                var name = c.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "";
                if (type == "url")
                {
                    var url = c.TryGetProperty("url", out var u) ? u.GetString() ?? "" : "";
                    if (url.StartsWith("http", StringComparison.OrdinalIgnoreCase)) result.Add((name, url, folder));
                }
                else if (type == "folder") Walk(c, JoinFolder(folder, name));
            }
        }

        if (roots.TryGetProperty("bookmark_bar", out var bar)) Walk(bar, "");
        foreach (var (key, label) in new[] { ("other", "Other bookmarks"), ("synced", "Mobile bookmarks") })
        {
            if (!roots.TryGetProperty(key, out var r)) continue;
            var name = r.TryGetProperty("name", out var n) ? n.GetString() : null;
            Walk(r, string.IsNullOrWhiteSpace(name) ? label : name);
        }
        return result;
    }

    /// <summary>bookmarks.html from any browser, or a Chromium "Bookmarks" file.</summary>
    public static List<(string Title, string Url, string Folder)> ParseAny(string text) =>
        text.TrimStart().StartsWith("{") ? ParseChromeJson(text) : ParseNetscape(text);

    public static List<(string Title, string Url, string Folder)> ParseNetscape(string html)
    {
        var result = new List<(string, string, string)>();
        var stack = new List<string>();
        string? pending = null;
        foreach (Match m in NetscapeToken.Matches(html))
        {
            var t = m.Value;
            // the other browser's own bookmarks bar becomes Hush's bar (no folder)
            if (t.StartsWith("<H3", StringComparison.OrdinalIgnoreCase))
                pending = Regex.IsMatch(t, "PERSONAL_TOOLBAR_FOLDER\\s*=\\s*\"true\"", RegexOptions.IgnoreCase) ? "\u0001" : StripTags(m.Groups[1].Value);
            else if (t.StartsWith("<A", StringComparison.OrdinalIgnoreCase))
            {
                var url = WebUtility.HtmlDecode(m.Groups[2].Value.Trim());
                if (url.StartsWith("http", StringComparison.OrdinalIgnoreCase))
                    result.Add((StripTags(m.Groups[3].Value), url, stack.Count > 0 ? stack[^1] : ""));
            }
            else if (t.StartsWith("<DL", StringComparison.OrdinalIgnoreCase))
            {
                // folders keep their full path ("Travel/Portugal"); the toolbar folder is Hush's top level
                var parent = stack.Count > 0 ? stack[^1] : "";
                stack.Add(pending == null ? parent : pending == "\u0001" ? "" : JoinFolder(parent, pending));
                pending = null;
            }
            else if (stack.Count > 0) stack.RemoveAt(stack.Count - 1);
        }
        return result;
    }
}

public class HistoryEntry
{
    [JsonPropertyName("u")] public string Url { get; set; } = "";
    [JsonPropertyName("t")] public string Title { get; set; } = "";
    [JsonPropertyName("d")] public long Time { get; set; }

    [JsonIgnore] public string Host => UrlUtil.DisplayHost(Url);
    [JsonIgnore] public string Heading => string.IsNullOrWhiteSpace(Title) ? Host : Title;
    [JsonIgnore] public string When => DateTimeOffset.FromUnixTimeMilliseconds(Time).ToLocalTime().ToString("dd/MM  HH:mm");
}

public class HistoryStore
{
    private readonly string _file;
    public List<HistoryEntry> Items { get; private set; } = new();

    public HistoryStore(string file)
    {
        _file = file;
        try
        {
            if (File.Exists(file)) Items = JsonSerializer.Deserialize<List<HistoryEntry>>(File.ReadAllText(file)) ?? new();
        }
        catch
        {
        }
    }

    public void Add(string url, string title)
    {
        if (!url.StartsWith("http", StringComparison.OrdinalIgnoreCase)) return;
        long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        if (Items.Count > 0 && UrlUtil.SameUrl(Items[0].Url, url))
        {
            if (!string.IsNullOrWhiteSpace(title)) Items[0].Title = title;
            Items[0].Time = now;
        }
        else
        {
            Items.Insert(0, new HistoryEntry { Url = url, Title = title, Time = now });
            if (Items.Count > 1500) Items.RemoveRange(1500, Items.Count - 1500);
        }
        Save();
    }

    public void Remove(HistoryEntry e)
    {
        Items.Remove(e);
        Save();
    }

    public void Clear()
    {
        Items.Clear();
        Save();
    }

    private void Save()
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_file)!);
            File.WriteAllText(_file, JsonSerializer.Serialize(Items));
        }
        catch
        {
        }
    }
}
