/* Runs after Readability.js in the page: returns the article as JSON text, or "" when the page isn't an article. */
(function () {
  try {
    var doc = document.cloneNode(true);
    var a = new Readability(doc, { charThreshold: 400 }).parse();
    if (!a || !a.content || (a.length || 0) < 400) return '';
    return JSON.stringify({ title: a.title || document.title || '', byline: a.byline || '', site: a.siteName || '', content: a.content, length: a.length || 0, lang: document.documentElement.lang || '' });
  } catch (e) {
    return '';
  }
})();
