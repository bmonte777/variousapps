using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Hush;

/// <summary>
/// Bookmark sync through a secret GitHub Gist you own. Hush talks to api.github.com only, only when you
/// press "Sync now", and only with the token you pasted. Same file format as the Android app.
/// </summary>
public static class GistSync
{
    private const string FileName = "hush-bookmarks.json";
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(30) };

    private static async Task<string> Call(HttpMethod method, string url, string token, string? body = null)
    {
        using var req = new HttpRequestMessage(method, url);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        req.Headers.Accept.ParseAdd("application/vnd.github+json");
        req.Headers.Add("X-GitHub-Api-Version", "2022-11-28");
        req.Headers.UserAgent.ParseAdd("Hush");
        if (body != null) req.Content = new StringContent(body, Encoding.UTF8, "application/json");
        using var resp = await Http.SendAsync(req);
        var text = await resp.Content.ReadAsStringAsync();
        if (!resp.IsSuccessStatusCode)
        {
            int c = (int)resp.StatusCode;
            throw new IOException($"GitHub said {c}" + (c == 401 ? " (token not accepted)" : c == 404 ? " (gist not found)" : ""));
        }
        return text;
    }

    private static string Payload(string content) =>
        new JsonObject { ["files"] = new JsonObject { [FileName] = new JsonObject { ["content"] = content } } }.ToJsonString();

    private static string Seal(string json, string pass) => pass.Length == 0 ? json : SyncCrypto.Encrypt(json, pass);

    public static async Task<string> SyncAsync(Settings s, BookmarkStore store)
    {
        var pass = s.SyncPassphrase;
        var token = s.GistToken.Trim();
        if (token.Length == 0) return "Paste a GitHub token in Settings first";
        try
        {
            var local = store.All.ToList();
            var id = s.GistId.Trim();
            if (id.Length == 0)
            {
                var body = new JsonObject
                {
                    ["description"] = "Hush bookmarks (sync)",
                    ["public"] = false,
                    ["files"] = new JsonObject { [FileName] = new JsonObject { ["content"] = Seal(BookmarkStore.ToJson(local), pass) } }
                }.ToJsonString();
                var created = await Call(HttpMethod.Post, "https://api.github.com/gists", token, body);
                s.GistId = JsonNode.Parse(created)!["id"]!.GetValue<string>();
                s.LastSync = Stamp();
                s.Save();
                return $"Created your sync gist and uploaded {local.Count(b => !b.Deleted)} bookmarks" + (pass.Length > 0 ? " (encrypted)" : "");
            }
            var g = JsonNode.Parse(await Call(HttpMethod.Get, $"https://api.github.com/gists/{id}", token))!;
            var remote = new List<Bookmark>();
            var f = g["files"]?[FileName];
            bool remoteSealed = false;
            if (f != null)
            {
                var truncated = f["truncated"]?.GetValue<bool>() ?? false;
                var text = truncated ? await Call(HttpMethod.Get, f["raw_url"]!.GetValue<string>(), token) : f["content"]!.GetValue<string>();
                if (SyncCrypto.IsEncrypted(text))
                {
                    remoteSealed = true;
                    if (pass.Length == 0) return "Your synced bookmarks are locked with a passphrase. Enter it in Settings → Bookmark sync.";
                    try
                    {
                        text = SyncCrypto.Decrypt(text, pass);
                    }
                    catch (System.Security.Cryptography.CryptographicException)
                    {
                        return "Wrong sync passphrase — it must be the same on all your devices.";
                    }
                }
                remote = BookmarkStore.Parse(text);
            }
            var merged = BookmarkStore.Merge(local, remote);
            store.ReplaceAll(merged);
            // upload when anything changed, or when the gist must switch between plain and encrypted
            if (BookmarkStore.Canonical(merged) != BookmarkStore.Canonical(remote) || remoteSealed != (pass.Length > 0))
                await Call(HttpMethod.Patch, $"https://api.github.com/gists/{id}", token, Payload(Seal(BookmarkStore.ToJson(merged), pass)));
            s.LastSync = Stamp();
            s.Save();
            return $"Synced: {merged.Count(b => !b.Deleted)} bookmarks" + (pass.Length > 0 ? " · encrypted" : "");
        }
        catch (Exception e)
        {
            return "Sync failed: " + e.Message;
        }
    }

    private static string Stamp() => DateTime.Now.ToString("yyyy-MM-dd HH:mm");
}
