package com.bmonte.hush

import android.util.Base64
import org.json.JSONObject
import java.security.SecureRandom
import java.text.Normalizer
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * End-to-end encryption for bookmark sync: PBKDF2-SHA256 (210,000 rounds) turns the passphrase into a key,
 * AES-256-GCM seals the bookmarks. GitHub only ever stores the sealed text. Same format as the Windows app.
 */
object SyncCrypto {
    private const val ROUNDS = 210_000

    fun isEncrypted(text: String): Boolean = try {
        JSONObject(text).optString("cipher") == "AES-256-GCM"
    } catch (e: Exception) {
        false
    }

    /** PBKDF2-HMAC-SHA256 on the UTF-8 bytes of the passphrase — one 32-byte block, written out so both apps agree exactly. */
    private fun key(pass: String, salt: ByteArray, rounds: Int): ByteArray {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(Normalizer.normalize(pass, Normalizer.Form.NFC).toByteArray(Charsets.UTF_8), "HmacSHA256"))
        mac.update(salt)
        var u = mac.doFinal(byteArrayOf(0, 0, 0, 1))
        val t = u.copyOf()
        for (i in 1 until rounds) {
            u = mac.doFinal(u)
            for (j in t.indices) t[j] = (t[j].toInt() xor u[j].toInt()).toByte()
        }
        return t
    }

    private fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.NO_WRAP)
    private fun unb64(s: String) = Base64.decode(s, Base64.DEFAULT)

    fun encrypt(plain: String, pass: String): String {
        val rnd = SecureRandom()
        val salt = ByteArray(16).also { rnd.nextBytes(it) }
        val iv = ByteArray(12).also { rnd.nextBytes(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key(pass, salt, ROUNDS), "AES"), GCMParameterSpec(128, iv))
        val sealed = c.doFinal(plain.toByteArray(Charsets.UTF_8)) // ciphertext followed by the 16-byte tag
        return JSONObject()
            .put("version", 2).put("cipher", "AES-256-GCM").put("kdf", "PBKDF2-SHA256").put("iterations", ROUNDS)
            .put("salt", b64(salt)).put("iv", b64(iv)).put("data", b64(sealed))
            .toString()
    }

    /** Throws when the passphrase is wrong (AEADBadTagException). */
    fun decrypt(text: String, pass: String): String {
        val j = JSONObject(text)
        val salt = unb64(j.getString("salt"))
        val iv = unb64(j.getString("iv"))
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, SecretKeySpec(key(pass, salt, j.optInt("iterations", ROUNDS)), "AES"), GCMParameterSpec(128, iv))
        return String(c.doFinal(unb64(j.getString("data"))), Charsets.UTF_8)
    }
}
