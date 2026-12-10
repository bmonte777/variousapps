using System.Windows;

namespace Hush;

/// <summary>A folder line in the bookmarks panel.</summary>
public sealed class FolderRow
{
    public string Path { get; init; } = "";
    public string Name => BookmarkStore.LastSegment(Path);
    public int Depth { get; init; }
    public bool Expanded { get; init; }
    public int Count { get; init; }
    public Thickness Indent => new(Depth * 18, 0, 0, 0);
    public string Arrow => Expanded ? "" : "";
}

/// <summary>A bookmark line in the bookmarks panel.</summary>
public sealed class MarkRow
{
    public Bookmark Mark { get; init; } = null!;
    public int Depth { get; init; }
    public string Sub { get; init; } = "";
    public string Title => Mark.Title;
    public string Initial => Mark.Initial;
    public Thickness Indent => new(Depth * 18 + 2, 0, 0, 0);
}

/// <summary>Turns the flat bookmark list (each with a folder path like "Travel/Portugal") into panel rows, in your own order.</summary>
public static class BookmarkTree
{
    public static List<object> Build(IReadOnlyList<Bookmark> all, ISet<string> expanded)
    {
        var live = all.Where(b => !b.Deleted).ToList();
        var rows = new List<object>();
        void Level(string path, int depth)
        {
            var seen = new HashSet<string>();
            foreach (var b in live)
            {
                if (b.Folder == path)
                {
                    rows.Add(new MarkRow { Mark = b, Depth = depth, Sub = b.Host });
                }
                else if (BookmarkStore.ChildOf(path, b.Folder) is { } child && seen.Add(child))
                {
                    bool open = expanded.Contains(child);
                    rows.Add(new FolderRow { Path = child, Depth = depth, Expanded = open, Count = live.Count(x => x.Folder == child || BookmarkStore.IsUnder(child, x.Folder)) });
                    if (open) Level(child, depth + 1);
                }
            }
        }
        Level("", 0);
        return rows;
    }

    /// <summary>Search: matching bookmarks from every folder, with the folder shown under each.</summary>
    public static List<object> Search(IReadOnlyList<Bookmark> all, string q) =>
        all.Where(b => !b.Deleted && (b.Title.Contains(q, StringComparison.OrdinalIgnoreCase) || b.Url.Contains(q, StringComparison.OrdinalIgnoreCase) || b.Folder.Contains(q, StringComparison.OrdinalIgnoreCase)))
            .Select(b => (object)new MarkRow { Mark = b, Depth = 0, Sub = b.Folder.Length > 0 ? $"{b.Host}  ·  {b.Folder.Replace("/", " › ")}" : b.Host })
            .ToList();
}
