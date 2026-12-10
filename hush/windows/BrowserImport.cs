using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace Hush;

/// <summary>One browser profile on this computer that has bookmarks Hush can read.</summary>
public sealed class ImportSource
{
    public string Name { get; init; } = "";
    public bool Gecko { get; init; }          // Firefox family (places.sqlite) vs Chromium family (Bookmarks JSON)
    public string Path { get; init; } = "";   // Bookmarks file, or the Firefox profile folder
    public List<(string Title, string Url, string Folder)> Items { get; set; } = new();
}

/// <summary>Finds other browsers on this PC and reads their bookmarks, read-only, without them having to be closed.</summary>
public static class BrowserImport
{
    private static readonly (string Name, string Dir, bool Roaming)[] Chromium =
    {
        ("Google Chrome", @"Google\Chrome\User Data", false),
        ("Microsoft Edge", @"Microsoft\Edge\User Data", false),
        ("Brave", @"BraveSoftware\Brave-Browser\User Data", false),
        ("Vivaldi", @"Vivaldi\User Data", false),
        ("Opera", @"Opera Software\Opera Stable", true),
        ("Opera GX", @"Opera Software\Opera GX Stable", true),
        ("Chromium", @"Chromium\User Data", false),
        ("Thorium", @"Thorium\User Data", false),
        ("Yandex", @"Yandex\YandexBrowser\User Data", false),
    };

    private static readonly (string Name, string Dir)[] GeckoBrowsers =
    {
        ("Firefox", @"Mozilla\Firefox"),
        ("LibreWolf", "librewolf"),
        ("Waterfox", "Waterfox"),
        ("Floorp", "Floorp"),
        ("Zen", "zen"),
    };

    public static List<ImportSource> Find()
    {
        var found = new List<ImportSource>();
        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var roaming = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);

        foreach (var (name, dir, isRoaming) in Chromium)
        {
            var root = System.IO.Path.Combine(isRoaming ? roaming : local, dir);
            if (!Directory.Exists(root)) continue;
            var names = ProfileNames(root);
            var profiles = new List<(string Label, string File)>();
            if (File.Exists(System.IO.Path.Combine(root, "Bookmarks"))) profiles.Add(("", System.IO.Path.Combine(root, "Bookmarks")));
            foreach (var sub in SafeDirs(root))
            {
                var f = System.IO.Path.Combine(sub, "Bookmarks");
                if (!File.Exists(f)) continue;
                var key = System.IO.Path.GetFileName(sub);
                profiles.Add((names.TryGetValue(key, out var n) ? n : key, f));
            }
            foreach (var (label, file) in profiles)
            {
                try
                {
                    var items = BookmarkStore.ParseChromeJson(ReadShared(file));
                    if (items.Count == 0) continue;
                    found.Add(new ImportSource { Name = profiles.Count > 1 && label.Length > 0 ? $"{name} — {label}" : name, Path = file, Items = items });
                }
                catch
                {
                }
            }
        }

        foreach (var (name, dir) in GeckoBrowsers)
        {
            var profilesDir = System.IO.Path.Combine(roaming, dir, "Profiles");
            if (!Directory.Exists(profilesDir)) continue;
            var hits = new List<ImportSource>();
            foreach (var p in SafeDirs(profilesDir))
            {
                if (!File.Exists(System.IO.Path.Combine(p, "places.sqlite"))) continue;
                try
                {
                    var items = ReadGecko(p);
                    if (items.Count == 0) continue;
                    var folder = System.IO.Path.GetFileName(p);
                    var dot = folder.IndexOf('.');
                    hits.Add(new ImportSource { Name = folder.Substring(dot + 1), Gecko = true, Path = p, Items = items });
                }
                catch (Exception ex)
                {
                    App.Log(ex);
                }
            }
            foreach (var h in hits)
                found.Add(new ImportSource { Name = hits.Count > 1 ? $"{name} — {h.Name}" : name, Gecko = true, Path = h.Path, Items = h.Items });
        }
        return found;
    }

    private static IEnumerable<string> SafeDirs(string root)
    {
        try
        {
            return Directory.GetDirectories(root);
        }
        catch
        {
            return Array.Empty<string>();
        }
    }

    /// <summary>Chrome's "Local State" maps profile folders (Default, Profile 1 …) to the names people gave them.</summary>
    private static Dictionary<string, string> ProfileNames(string root)
    {
        var map = new Dictionary<string, string>();
        try
        {
            var f = System.IO.Path.Combine(root, "Local State");
            if (!File.Exists(f)) return map;
            using var doc = JsonDocument.Parse(ReadShared(f));
            if (doc.RootElement.TryGetProperty("profile", out var p) && p.TryGetProperty("info_cache", out var cache))
                foreach (var e in cache.EnumerateObject())
                    if (e.Value.TryGetProperty("name", out var n) && n.GetString() is { Length: > 0 } s)
                        map[e.Name] = s;
        }
        catch
        {
        }
        return map;
    }

    /// <summary>Reads a file another program has open.</summary>
    private static string ReadShared(string path)
    {
        using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        using var r = new StreamReader(fs);
        return r.ReadToEnd();
    }

    private static void CopyShared(string from, string to)
    {
        using var src = new FileStream(from, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        using var dst = File.Create(to);
        src.CopyTo(dst);
    }

    /// <summary>Firefox keeps bookmarks in places.sqlite. A copy is read, so Firefox can stay open.</summary>
    private static List<(string Title, string Url, string Folder)> ReadGecko(string profile)
    {
        var result = new List<(string, string, string)>();
        var tmp = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "hush-import-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tmp);
        try
        {
            var db = System.IO.Path.Combine(tmp, "places.sqlite");
            CopyShared(System.IO.Path.Combine(profile, "places.sqlite"), db);
            var wal = System.IO.Path.Combine(profile, "places.sqlite-wal");
            if (File.Exists(wal)) CopyShared(wal, db + "-wal");

            var nodes = new Dictionary<long, (long Parent, int Type, string Title, string Guid, string Url, int Pos)>();
            using (var con = new SqliteConnection($"Data Source={db};Pooling=False"))
            {
                con.Open();
                using var cmd = con.CreateCommand();
                cmd.CommandText = "SELECT b.id, b.parent, b.type, IFNULL(b.title,''), IFNULL(b.guid,''), IFNULL(p.url,''), b.position " +
                                  "FROM moz_bookmarks b LEFT JOIN moz_places p ON p.id = b.fk";
                using var rd = cmd.ExecuteReader();
                while (rd.Read())
                    nodes[rd.GetInt64(0)] = (rd.GetInt64(1), rd.GetInt32(2), rd.GetString(3), rd.GetString(4), rd.GetString(5), rd.GetInt32(6));
            }

            var children = nodes.GroupBy(n => n.Value.Parent).ToDictionary(g => g.Key, g => g.OrderBy(x => x.Value.Pos).Select(x => x.Key).ToList());

            void Walk(long id, string folder)
            {
                if (!children.TryGetValue(id, out var kids)) return;
                foreach (var k in kids)
                {
                    var n = nodes[k];
                    if (n.Type == 1 && n.Url.StartsWith("http", StringComparison.OrdinalIgnoreCase)) result.Add((n.Title, n.Url, folder));
                    else if (n.Type == 2) Walk(k, BookmarkStore.JoinFolder(folder, n.Title));
                }
            }

            // toolbar first (it becomes Hush's bar), then the menu, other and mobile bookmarks
            foreach (var (guid, label) in new[] { ("toolbar_____", ""), ("menu________", "Bookmarks Menu"), ("unfiled_____", "Other Bookmarks"), ("mobile______", "Mobile Bookmarks") })
            {
                var root = nodes.FirstOrDefault(n => n.Value.Guid == guid);
                if (root.Key != 0) Walk(root.Key, label);
            }
        }
        finally
        {
            try
            {
                Directory.Delete(tmp, true);
            }
            catch
            {
            }
        }
        return result;
    }
}
