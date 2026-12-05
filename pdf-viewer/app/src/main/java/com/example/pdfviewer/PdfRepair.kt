package com.example.pdfviewer

import android.content.Context
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.encryption.AccessPermission
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException
import com.tom_roush.pdfbox.pdmodel.encryption.StandardProtectionPolicy
import java.io.File
import java.util.UUID

/**
 * PDFBox helpers for the files Android's own PdfRenderer refuses.
 */
object PdfRepair {

    /**
     * Loads [source] with PDFBox (which tolerates broken cross-reference tables and similar damage),
     * removes any encryption, and writes a clean copy that PdfRenderer can open.
     * Throws [PasswordProtectedException] when the PDF really needs a password to be read.
     */
    fun readableCopy(context: Context, source: File, password: String?): File {
        PDFBoxResourceLoader.init(context.applicationContext)
        val dir = File(context.cacheDir, "open").apply { mkdirs() }
        val out = File(dir, "readable-${System.nanoTime()}.pdf")
        try {
            load(source, password).use { doc ->
                if (doc.isEncrypted) doc.isAllSecurityToBeRemoved = true
                doc.save(out)
            }
        } catch (e: Exception) {
            out.delete()
            throw e
        }
        return out
    }

    /** Opens [file] with PDFBox, mapping "needs a password" to [PasswordProtectedException]. */
    fun load(file: File, password: String?): PDDocument = try {
        PDDocument.load(file, password ?: "", MemoryUsageSetting.setupTempFileOnly())
    } catch (e: InvalidPasswordException) {
        throw PasswordProtectedException(wrong = !password.isNullOrEmpty())
    }

    /**
     * Before saving a PDF that was encrypted: files that only carried restrictions (they open without a
     * password) are saved without them; files that need a password keep needing the same one.
     */
    fun prepareEncryptionForSave(doc: PDDocument, password: String?) {
        if (!doc.isEncrypted) return
        if (password.isNullOrEmpty()) {
            doc.isAllSecurityToBeRemoved = true
            return
        }
        val current = doc.currentAccessPermission
        val permissions = if (current.isOwnerPermission) AccessPermission() else AccessPermission(current.permissionBytes)
        val owner = if (current.isOwnerPermission) password else UUID.randomUUID().toString()
        val policy = StandardProtectionPolicy(owner, password, permissions)
        policy.encryptionKeyLength = 128
        doc.protect(policy)
    }
}
