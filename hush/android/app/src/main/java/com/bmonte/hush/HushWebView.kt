package com.bmonte.hush

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Rect
import android.view.ActionMode
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.webkit.WebView
import org.json.JSONArray

/**
 * A WebView whose text-selection toolbar also offers "Search" (default engine) and "Search with…".
 * onSearch gets the selected text and whether to ask which engine.
 */
@SuppressLint("ViewConstructor")
class HushWebView(context: Context, private val onSearch: (text: String, choose: Boolean) -> Unit) : WebView(context) {

    override fun startActionMode(callback: ActionMode.Callback?, type: Int): ActionMode? =
        super.startActionMode(callback?.let { SearchCallback(it) }, type)

    override fun startActionMode(callback: ActionMode.Callback?): ActionMode? =
        super.startActionMode(callback?.let { SearchCallback(it) })

    /** Selected text in the page, including inside text boxes. */
    private fun withSelection(done: (String) -> Unit) {
        evaluateJavascript(
            "(function(){var a=document.activeElement;" +
                "if(a&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT')&&typeof a.selectionStart==='number')" +
                "{return a.value.substring(a.selectionStart,a.selectionEnd)}" +
                "return String(window.getSelection())})()"
        ) { raw ->
            val text = try {
                JSONArray("[$raw]").optString(0, "")
            } catch (e: Exception) {
                ""
            }
            val clean = text.split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ").take(400)
            if (clean.isNotEmpty()) done(clean)
        }
    }

    private inner class SearchCallback(private val base: ActionMode.Callback) : ActionMode.Callback2() {
        override fun onCreateActionMode(mode: ActionMode, menu: Menu): Boolean {
            val ok = base.onCreateActionMode(mode, menu)
            menu.add(Menu.NONE, ID_SEARCH, 20, "Search")
            menu.add(Menu.NONE, ID_SEARCH_WITH, 21, "Search with…")
            return ok
        }

        override fun onPrepareActionMode(mode: ActionMode, menu: Menu): Boolean = base.onPrepareActionMode(mode, menu)

        override fun onActionItemClicked(mode: ActionMode, item: MenuItem): Boolean {
            if (item.itemId == ID_SEARCH || item.itemId == ID_SEARCH_WITH) {
                val choose = item.itemId == ID_SEARCH_WITH
                withSelection { onSearch(it, choose) }
                mode.finish()
                return true
            }
            return base.onActionItemClicked(mode, item)
        }

        override fun onDestroyActionMode(mode: ActionMode) = base.onDestroyActionMode(mode)

        override fun onGetContentRect(mode: ActionMode, view: View, outRect: Rect) {
            if (base is ActionMode.Callback2) base.onGetContentRect(mode, view, outRect)
            else super.onGetContentRect(mode, view, outRect)
        }
    }

    companion object {
        private const val ID_SEARCH = 0x4855_0001
        private const val ID_SEARCH_WITH = 0x4855_0002
    }
}
