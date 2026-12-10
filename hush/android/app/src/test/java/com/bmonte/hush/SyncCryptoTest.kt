package com.bmonte.hush

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The phone and the PC must open each other's encrypted sync files: both are checked against the same reference file. */
class SyncCryptoTest {
    private val vector = JSONObject(File("../../tools/e2e/crypto-vector.json").readText())

    @Test
    fun opensTheReferenceFile() {
        assertEquals(vector.getString("plain"), SyncCrypto.decrypt(vector.getString("sealed"), vector.getString("passphrase")))
        assertTrue(SyncCrypto.isEncrypted(vector.getString("sealed")))
    }

    @Test
    fun roundTrip() {
        val sealed = SyncCrypto.encrypt("hello ✓", "pass phrase")
        assertEquals("hello ✓", SyncCrypto.decrypt(sealed, "pass phrase"))
    }

    @Test(expected = Exception::class)
    fun wrongPassphraseFails() {
        SyncCrypto.decrypt(vector.getString("sealed"), "not it")
    }
}
