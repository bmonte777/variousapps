using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Hush;

/// <summary>
/// Element hiding (ad leftovers, cookie notices) and the other page scripts, from the files in the "web" folder
/// shared with the Android app. Builds:
///  • the document-start script (generic rules keyed by class/id, cookie-banner rejection, your hidden elements),
///  • a small per-site script (EasyList rules for that site and its exceptions).
/// </summary>
public sealed class Filters
{
    private sealed class List
    {
        public List<string> Lowly = new();
        public Dictionary<string, string> Keyed = new(); // token -> "1" (the token itself) or "sel\nsel"
        public Dictionary<string, List<string>> Specific = new();
        public Dictionary<string, List<string>> Except = new();
    }

    private static string Dir => Path.Combine(AppContext.BaseDirectory, "web");
    private static readonly JsonSerializerOptions Js = new() { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    private readonly List _ads = new(), _cookies = new();
    private string _content = "", _picker = "", _readability = "", _extract = "", _reader = "";
    private readonly Dictionary<string, string> _siteCache = new();

    /// <summary>Random per launch: names the style element and the "already ran" flag, so pages can't predict them.</summary>
    public string Mark { get; } = "h" + Guid.NewGuid().ToString("N").Substring(0, 10);
    public string Version { get; private set; } = "";
    public bool Loaded { get; private set; }

    public async Task LoadAsync()
    {
        await Task.Run(() =>
        {
            try
            {
                _content = Read("content.js");
                _picker = Read("picker.js");
                _readability = Read("Readability.js");
                _extract = Read("extract.js");
                _reader = Read("reader.html");
                using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(Dir, "filters.json")));
                Version = doc.RootElement.TryGetProperty("version", out var v) ? v.GetString() ?? "" : "";
                Fill(_ads, doc.RootElement.GetProperty("ads"));
                Fill(_cookies, doc.RootElement.GetProperty("cookies"));
                Loaded = true;
            }
            catch (Exception ex)
            {
                App.Log(ex);
            }
        });
    }

    private static string Read(string name)
    {
        var p = Path.Combine(Dir, name);
        return File.Exists(p) ? File.ReadAllText(p) : "";
    }

    private static void Fill(List l, JsonElement e)
    {
        foreach (var s in e.GetProperty("lowly").EnumerateArray()) l.Lowly.Add(s.GetString()!);
        foreach (var p in e.GetProperty("keyed").EnumerateObject())
            l.Keyed[p.Name] = p.Value.ValueKind == JsonValueKind.Number ? "1" : p.Value.GetString()!;
        foreach (var p in e.GetProperty("specific").EnumerateObject())
            l.Specific[p.Name] = p.Value.EnumerateArray().Select(x => x.GetString()!).ToList();
        foreach (var p in e.GetProperty("except").EnumerateObject())
            l.Except[p.Name] = p.Value.EnumerateArray().Select(x => x.GetString()!).ToList();
    }

    public void ClearCache() => _siteCache.Clear();

    // ------------------------------------------------------------------ document-start script

    public string ContentScript(Settings s)
    {
        if (_content.Length == 0) return "";
        var lists = new List<List>();
        if (s.HideAds) lists.Add(_ads);
        if (s.RejectCookies) lists.Add(_cookies);
        var lowly = lists.SelectMany(l => l.Lowly).Distinct().ToList();
        var keyed = new Dictionary<string, string>();
        foreach (var l in lists)
            foreach (var (tok, v) in l.Keyed)
            {
                var sels = v == "1" ? tok : v;
                keyed[tok] = keyed.TryGetValue(tok, out var have) ? (have == "1" ? tok : have) + "\n" + sels : v;
            }
        var keyedObj = new JsonObject();
        foreach (var (tok, v) in keyed) keyedObj[tok] = v == "1" ? JsonValue.Create(1) : JsonValue.Create(v);
        var keyedJson = keyedObj.ToJsonString(Js);
        var hidden = new JsonObject();
        foreach (var (host, sels) in s.HiddenElements) if (sels.Count > 0) hidden[host] = new JsonArray(sels.Select(x => (JsonNode)JsonValue.Create(x)!).ToArray());

        var cfg = new StringBuilder();
        cfg.Append("{mark:").Append(JsonSerializer.Serialize(Mark, Js));
        cfg.Append(",ads:").Append(s.HideAds ? "true" : "false");
        cfg.Append(",cookies:").Append(s.RejectCookies ? "true" : "false");
        cfg.Append(",lowly:").Append(JsonSerializer.Serialize(lowly, Js));
        // the big class/id table is only read in the top page (fast JSON.parse path); frames still get cookie handling
        cfg.Append(",keyed:(window.top===window?JSON.parse(").Append(JsonSerializer.Serialize(keyedJson, Js)).Append("):{})");
        cfg.Append(",allow:").Append(JsonSerializer.Serialize(s.AllowSites, Js));
        cfg.Append(",hidden:").Append(hidden.ToJsonString(Js));
        cfg.Append('}');
        int at = _content.LastIndexOf("__HUSH_CONFIG__", StringComparison.Ordinal);
        return at < 0 ? "" : _content.Substring(0, at) + cfg + _content.Substring(at + "__HUSH_CONFIG__".Length);
    }

    // ------------------------------------------------------------------ per-site script

    private static IEnumerable<string> Keys(string host)
    {
        var parts = host.Split('.');
        for (int i = 0; i < parts.Length - 1; i++)
        {
            yield return string.Join('.', parts.Skip(i));
            yield return parts[i] + ".*"; // EasyList "example.*" (any top-level domain)
        }
    }

    public string SiteScript(Settings s, string? host)
    {
        if (string.IsNullOrEmpty(host) || (!s.HideAds && !s.RejectCookies)) return "";
        host = host.ToLowerInvariant();
        var key = $"{host}|{s.HideAds}|{s.RejectCookies}";
        if (_siteCache.TryGetValue(key, out var cached)) return cached;
        var specific = new List<string>();
        var except = new HashSet<string>();
        foreach (var l in new[] { s.HideAds ? _ads : null, s.RejectCookies ? _cookies : null })
        {
            if (l == null) continue;
            foreach (var k in Keys(host))
            {
                if (l.Specific.TryGetValue(k, out var sp)) specific.AddRange(sp);
                if (l.Except.TryGetValue(k, out var ex)) foreach (var x in ex) except.Add(x);
            }
        }
        specific = specific.Where(x => !except.Contains(x)).Distinct().ToList();
        string script = "";
        if (specific.Count > 0 || except.Count > 0)
        {
            var sb = new StringBuilder();
            sb.Append("(function(){var s=document.querySelector('style[").Append(Mark).Append("]');if(!s||s.hushSite)return;s.hushSite=1;");
            sb.Append("var ex=new Set(").Append(JsonSerializer.Serialize(except.ToList(), Js)).Append(");s.hushExcept=ex;");
            sb.Append("if(ex.size){var t=s.textContent.split('\\n').filter(function(l){var i=l.lastIndexOf('{display:none');return i<0||!ex.has(l.slice(0,i))});s.textContent=t.join('\\n')+'\\n';}");
            sb.Append("var sp=").Append(JsonSerializer.Serialize(specific, Js)).Append(";");
            sb.Append("if(sp.length)s.appendChild(document.createTextNode(sp.map(function(x){return x+'{display:none!important}'}).join('\\n')+'\\n'));})();");
            script = sb.ToString();
        }
        if (_siteCache.Count > 300) _siteCache.Clear();
        _siteCache[key] = script;
        return script;
    }

    // ------------------------------------------------------------------ picker and reader

    public string PickerScript(string token) =>
        _picker.Length == 0 ? "" : _picker.Replace("__HUSH_PICK__", JsonSerializer.Serialize(new { token, platform = "windows" }, Js));

    public string ExtractScript => _readability.Length == 0 ? "" : _readability + "\n;" + _extract;

    public string ReaderPage(JsonNode article, string url, Settings s)
    {
        static string H(string? x) => System.Net.WebUtility.HtmlEncode(x ?? "");
        var nonce = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(12));
        var site = article["site"]?.GetValue<string>() is { Length: > 0 } sn ? sn : (UrlUtil.Host(url) ?? "");
        var byline = article["byline"]?.GetValue<string>() ?? "";
        var length = article["length"]?.GetValue<int>() ?? 0;
        var minutes = Math.Max(1, (int)Math.Round(length / 1100.0)); // ~220 words a minute
        var by = string.Join(" · ", new[] { byline, $"{minutes} min read" }.Where(x => x.Length > 0));
        return _reader
            .Replace("{{LANG}}", H(article["lang"]?.GetValue<string>()))
            .Replace("{{THEME}}", H(s.ReaderTheme))
            .Replace("{{FONT}}", H(s.ReaderFont))
            .Replace("{{SIZE}}", s.ReaderSize.ToString())
            .Replace("{{NONCE}}", nonce)
            .Replace("{{TITLE}}", H(article["title"]?.GetValue<string>()))
            .Replace("{{BYLINE}}", H(by))
            .Replace("{{SITE}}", H(site))
            .Replace("{{URL}}", H(url))
            .Replace("{{SEND}}", "try{window.chrome.webview.postMessage('reader:'+m)}catch(e){}")
            .Replace("{{CONTENT}}", article["content"]?.GetValue<string>() ?? "");
    }
}
