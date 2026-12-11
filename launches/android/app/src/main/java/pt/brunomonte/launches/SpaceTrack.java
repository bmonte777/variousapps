package pt.brunomonte.launches;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Space-Track session for the app: log in, keep the session cookie for this call only, run each
 * query on Space-Track's own API, log out. Only basicspacedata queries on space-track.org.
 * Returns {"loginFailed":bool,"error":String|null,"results":[{"status":int,"body":String}]}.
 */
final class SpaceTrack {
    private static final String BASE = "https://www.space-track.org";
    private static final String UA = "Launches/2.3 (personal app; Android)";

    private SpaceTrack() {
    }

    static String run(String user, String pass, String urlsJson) {
        JSONObject out = new JSONObject();
        try {
            JSONArray urls = new JSONArray(urlsJson);
            if (urls.length() == 0 || urls.length() > 4) throw new IllegalArgumentException("Only Space-Track queries are allowed");
            for (int i = 0; i < urls.length(); i++) {
                if (!urls.getString(i).startsWith(BASE + "/basicspacedata/query/")) throw new IllegalArgumentException("Only Space-Track queries are allowed");
            }
            List<String> cookies = new ArrayList<>();
            String form = "identity=" + URLEncoder.encode(user, "UTF-8") + "&password=" + URLEncoder.encode(pass, "UTF-8");
            Object[] login = request("POST", BASE + "/ajaxauth/login", form, cookies);
            int status = (Integer) login[0];
            String body = (String) login[1];
            if (status == 401 || body.contains("Failed")) {
                return out.put("loginFailed", true).put("results", new JSONArray()).toString();
            }
            if (status != 200) {
                return out.put("loginFailed", false).put("error", "login answered " + status + ": " + (body.length() > 160 ? body.substring(0, 160) : body)).put("results", new JSONArray()).toString();
            }
            JSONArray results = new JSONArray();
            for (int i = 0; i < urls.length(); i++) {
                try {
                    Object[] r = request("GET", urls.getString(i), null, cookies);
                    results.put(new JSONObject().put("status", r[0]).put("body", r[1]));
                } catch (Exception e) {
                    results.put(new JSONObject().put("status", 0).put("body", String.valueOf(e.getMessage())));
                }
            }
            try { request("GET", BASE + "/ajaxauth/logout", null, cookies); } catch (Exception ignored) { }
            return out.put("loginFailed", false).put("results", results).toString();
        } catch (Exception e) {
            try {
                return out.put("loginFailed", false).put("error", String.valueOf(e.getMessage())).put("results", new JSONArray()).toString();
            } catch (Exception e2) {
                return "{\"error\":\"Space-Track request failed\"}";
            }
        }
    }

    /** One request; collects the server's cookies into `cookies` and sends them back. */
    private static Object[] request(String method, String url, String form, List<String> cookies) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(20000);
        c.setReadTimeout(90000);
        c.setRequestMethod(method);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Accept", "application/json");
        if (!cookies.isEmpty()) c.setRequestProperty("Cookie", String.join("; ", cookies));
        if (form != null) {
            byte[] b = form.getBytes("UTF-8");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            c.setFixedLengthStreamingMode(b.length);
            try (OutputStream os = c.getOutputStream()) { os.write(b); }
        }
        try {
            int status = c.getResponseCode();
            for (Map.Entry<String, List<String>> h : c.getHeaderFields().entrySet()) {
                if (h.getKey() == null || !h.getKey().equalsIgnoreCase("Set-Cookie")) continue;
                for (String v : h.getValue()) {
                    String pair = v.split(";", 2)[0].trim();
                    String name = pair.split("=", 2)[0];
                    cookies.removeIf(x -> x.startsWith(name + "="));
                    if (!pair.isEmpty()) cookies.add(pair);
                }
            }
            InputStream is = status >= 400 ? c.getErrorStream() : c.getInputStream();
            String body = "";
            if (is != null) {
                try (InputStream in = is) {
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384];
                    int r;
                    while ((r = in.read(buf)) > 0) bo.write(buf, 0, r);
                    body = bo.toString("UTF-8");
                }
            }
            return new Object[]{status, body};
        } finally {
            c.disconnect();
        }
    }
}
