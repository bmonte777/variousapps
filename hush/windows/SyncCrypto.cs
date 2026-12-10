using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;

namespace Hush;

/// <summary>
/// End-to-end encryption for bookmark sync: PBKDF2-SHA256 (210,000 rounds) turns the passphrase into a key,
/// AES-256-GCM seals the bookmarks. GitHub only ever stores the sealed text. Same format as the Android app.
/// </summary>
public static class SyncCrypto
{
    private const int Rounds = 210_000;

    public static bool IsEncrypted(string text)
    {
        try
        {
            return JsonNode.Parse(text)?["cipher"]?.GetValue<string>() == "AES-256-GCM";
        }
        catch
        {
            return false;
        }
    }

    private static byte[] Key(string pass, byte[] salt, int rounds) =>
        Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(pass.Normalize(NormalizationForm.FormC)), salt, rounds, HashAlgorithmName.SHA256, 32);

    public static string Encrypt(string plain, string pass)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var iv = RandomNumberGenerator.GetBytes(12);
        var data = Encoding.UTF8.GetBytes(plain);
        var cipher = new byte[data.Length];
        var tag = new byte[16];
        using (var gcm = new AesGcm(Key(pass, salt, Rounds), 16)) gcm.Encrypt(iv, data, cipher, tag);
        var sealedBytes = cipher.Concat(tag).ToArray(); // ciphertext followed by the tag, like Java/Android
        return new JsonObject
        {
            ["version"] = 2,
            ["cipher"] = "AES-256-GCM",
            ["kdf"] = "PBKDF2-SHA256",
            ["iterations"] = Rounds,
            ["salt"] = Convert.ToBase64String(salt),
            ["iv"] = Convert.ToBase64String(iv),
            ["data"] = Convert.ToBase64String(sealedBytes)
        }.ToJsonString();
    }

    /// <summary>Throws CryptographicException when the passphrase is wrong.</summary>
    public static string Decrypt(string text, string pass)
    {
        var j = JsonNode.Parse(text)!;
        var salt = Convert.FromBase64String(j["salt"]!.GetValue<string>());
        var iv = Convert.FromBase64String(j["iv"]!.GetValue<string>());
        var all = Convert.FromBase64String(j["data"]!.GetValue<string>());
        int rounds = j["iterations"]?.GetValue<int>() ?? Rounds;
        var cipher = all.AsSpan(0, all.Length - 16).ToArray();
        var tag = all.AsSpan(all.Length - 16).ToArray();
        var plain = new byte[cipher.Length];
        using (var gcm = new AesGcm(Key(pass, salt, rounds), 16)) gcm.Decrypt(iv, cipher, tag, plain);
        return Encoding.UTF8.GetString(plain);
    }
}
