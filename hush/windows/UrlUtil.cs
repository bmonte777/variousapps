using System.Text.RegularExpressions;

namespace Hush;

public sealed record SearchEngine(string Id, string Label, string Template)
{
    public static readonly SearchEngine[] All =
    {
        new("duckduckgo", "DuckDuckGo", "https://duckduckgo.com/?q={0}"),
        new("brave", "Brave Search", "https://search.brave.com/search?q={0}"),
        new("startpage", "Startpage", "https://www.startpage.com/do/search?q={0}"),
        new("qwant", "Qwant", "https://www.qwant.com/?q={0}"),
        new("google", "Google", "https://www.google.com/search?q={0}"),
        new("bing", "Bing", "https://www.bing.com/search?q={0}"),
    };

    /// <summary>Extra places offered under "Search with" when text is selected.</summary>
    public static readonly SearchEngine[] Extras =
    {
        new("wikipedia", "Wikipedia", "https://en.wikipedia.org/w/index.php?search={0}"),
        new("youtube", "YouTube", "https://www.youtube.com/results?search_query={0}"),
        new("osm", "OpenStreetMap", "https://www.openstreetmap.org/search?query={0}"),
    };

    public static SearchEngine ById(string id) => All.FirstOrDefault(e => e.Id == id) ?? All[0];

    public string SearchUrl(string q) => string.Format(Template, Uri.EscapeDataString(q));
}

public static class UrlUtil
{
    private static readonly HashSet<string> TrackParams = new(StringComparer.OrdinalIgnoreCase)
    {
        "fbclid", "gclid", "gclsrc", "dclid", "gbraid", "wbraid", "msclkid", "yclid", "twclid", "ttclid",
        "li_fat_id", "igshid", "mc_eid", "mc_cid", "_hsenc", "_hsmi", "__hssc", "__hstc", "hsctatracking",
        "mkt_tok", "vero_id", "oly_enc_id", "oly_anon_id", "s_cid", "ref_src", "ref_url", "soc_src", "soc_trk",
        "_ga", "_gl", "pk_campaign", "pk_kwd", "pk_source", "pk_medium", "cmpid", "wickedid", "irclickid",
        "sc_cid", "epik", "fb_action_ids", "fb_action_types", "fb_source", "guccounter", "guce_referrer",
        "guce_referrer_sig", "mibextid"
    };

    private static readonly Regex Ipv4 = new(@"^\d{1,3}(\.\d{1,3}){3}$");

    public static bool IsTracking(string name) =>
        name.StartsWith("utm_", StringComparison.OrdinalIgnoreCase) || TrackParams.Contains(name);

    /// <summary>Removes well-known tracking parameters and leaves everything else untouched.</summary>
    public static string StripTracking(string url)
    {
        if (!url.StartsWith("http", StringComparison.OrdinalIgnoreCase) || url.IndexOf('?') < 0) return url;
        try
        {
            var u = new Uri(url);
            var parts = u.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries);
            var kept = parts.Where(p => !IsTracking(Uri.UnescapeDataString(p.Split('=')[0]))).ToArray();
            if (kept.Length == parts.Length) return url;
            var b = new UriBuilder(u) { Query = string.Join("&", kept) };
            return b.Uri.AbsoluteUri;
        }
        catch
        {
            return url;
        }
    }

    public static string? Host(string? url)
    {
        if (string.IsNullOrEmpty(url)) return null;
        return Uri.TryCreate(url, UriKind.Absolute, out var u) && !string.IsNullOrEmpty(u.Host) ? u.Host.ToLowerInvariant() : null;
    }

    public static bool IsLocalHost(string h) =>
        h == "localhost" || h.EndsWith(".local") || h.EndsWith(".lan") || h.EndsWith(".home.arpa") || Ipv4.IsMatch(h) || h.StartsWith("[");

    public static string DisplayHost(string url)
    {
        var h = Host(url);
        if (h == null) return url;
        return h.StartsWith("www.") ? h.Substring(4) : h;
    }

    public static bool SameUrl(string a, string b) => a.TrimEnd('/') == b.TrimEnd('/');

    /// <summary>Turns whatever was typed into a URL: an address if it looks like one, a search otherwise.</summary>
    public static string ToUrl(string input, SearchEngine engine)
    {
        var t = input.Trim();
        if (t.Length == 0) return "";
        if (t.StartsWith("http://", StringComparison.OrdinalIgnoreCase) || t.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) return t;
        if (!t.Contains(' '))
        {
            var hostPart = t.Split('/', '?', '#')[0];
            var idx = hostPart.LastIndexOf(':');
            var bare = idx > 0 ? hostPart.Substring(0, idx) : hostPart;
            if (bare == "localhost" || Ipv4.IsMatch(bare)) return "http://" + t;
            if (bare.Contains('.') && !bare.EndsWith('.') && !bare.StartsWith('.')) return "https://" + t;
        }
        return engine.SearchUrl(t);
    }

    /// <summary>64-bit FNV-1a over the part of s starting at index from. Same keys as the Android app.</summary>
    public static ulong Fnv64(string s, int from = 0)
    {
        ulong h = 14695981039346656037UL;
        unchecked
        {
            for (int i = from; i < s.Length; i++)
            {
                h ^= s[i];
                h *= 1099511628211UL;
            }
        }
        return h;
    }
}
