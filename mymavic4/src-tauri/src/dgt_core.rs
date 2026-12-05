//! DGT "Centro de Descarregamento de Dados" (cdd.dgterritorio.gov.pt): sign-in, STAC search and
//! tile download for the national LiDAR survey (MDS/MDT GeoTIFFs).
//!
//! The portal signs in through Keycloak (OpenID Connect) with a normal web form, then keeps the
//! session in cookies. Searches go to its STAC API; downloads answer with a redirect to a
//! short-lived storage link. This module keeps one signed-in client per account and signs in
//! again when the session expires.

use reqwest::{redirect::Policy, Client};
use std::sync::Mutex;
use std::time::{Duration, Instant};

const MAIN: &str = "https://cdd.dgterritorio.gov.pt";
const AUTH: &str = "https://auth.cdd.dgterritorio.gov.pt/realms/dgterritorio/protocol/openid-connect/auth";
const AUTH_HOST: &str = "https://auth.cdd.dgterritorio.gov.pt";
const REDIRECT: &str = "https://cdd.dgterritorio.gov.pt/auth/callback";
const CLIENT_ID: &str = "aai-oidc-dgt";
const SEARCH: &str = "https://cdd.dgterritorio.gov.pt/dgt-be/v1/search";
const UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 MyMavic4";
const SESSION_MAX: Duration = Duration::from_secs(20 * 60);

struct Session {
    client: Client,
    user: String,
    at: Instant,
}

static SESSION: Mutex<Option<Session>> = Mutex::new(None);

fn new_client() -> Result<Client, String> {
    Client::builder()
        .cookie_store(true)
        .redirect(Policy::limited(12))
        .user_agent(UA)
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())
}

fn net(e: reqwest::Error) -> String {
    format!("Could not reach the DGT portal ({e}). Check the internet connection.")
}

/// Undo the HTML escaping Keycloak puts in attribute values.
fn unescape(s: &str) -> String {
    s.replace("&amp;", "&").replace("&#x3D;", "=").replace("&#61;", "=").replace("&quot;", "\"").replace("&#39;", "'").replace("&lt;", "<").replace("&gt;", ">")
}

/// Value of an HTML attribute inside one tag (`name="value"` or `name='value'`).
fn attr(tag: &str, name: &str) -> Option<String> {
    let lower = tag.to_ascii_lowercase();
    let mut from = 0;
    while let Some(i) = lower[from..].find(&format!("{name}=")) {
        let at = from + i;
        // must be a whole attribute name
        let ok = at == 0 || matches!(lower.as_bytes()[at - 1], b' ' | b'\t' | b'\n' | b'\r');
        let v = at + name.len() + 1;
        if ok && v < tag.len() {
            let q = tag.as_bytes()[v];
            if q == b'"' || q == b'\'' {
                let rest = &tag[v + 1..];
                if let Some(end) = rest.find(q as char) {
                    return Some(unescape(&rest[..end]));
                }
            } else {
                let rest = &tag[v..];
                let end = rest.find(|c: char| c.is_whitespace() || c == '>').unwrap_or(rest.len());
                return Some(unescape(&rest[..end]));
            }
        }
        from = at + 1;
    }
    None
}

/// The sign-in form: its action URL and hidden fields.
pub fn parse_login_form(html: &str) -> Option<(String, Vec<(String, String)>)> {
    let lower = html.to_ascii_lowercase();
    let mut from = 0;
    while let Some(i) = lower[from..].find("<form") {
        let start = from + i;
        let tag_end = start + lower[start..].find('>')?;
        let end = lower[tag_end..].find("</form>").map(|e| tag_end + e).unwrap_or(lower.len());
        let body = &lower[tag_end..end];
        if body.contains("name=\"password\"") || body.contains("name='password'") || body.contains("type=\"password\"") {
            let action = attr(&html[start..tag_end], "action")?;
            let mut fields = Vec::new();
            let mut k = tag_end;
            while let Some(j) = lower[k..end].find("<input") {
                let s = k + j;
                let e = s + lower[s..].find('>').unwrap_or(0);
                let tag = &html[s..e];
                let ty = attr(tag, "type").unwrap_or_default().to_ascii_lowercase();
                if ty == "hidden" {
                    if let Some(n) = attr(tag, "name") {
                        fields.push((n, attr(tag, "value").unwrap_or_default()));
                    }
                }
                k = e.max(s + 1);
            }
            let action = if action.starts_with('/') { format!("{AUTH_HOST}{action}") } else { action };
            return Some((action, fields));
        }
        from = tag_end;
    }
    None
}

async fn login(user: &str, password: &str) -> Result<Client, String> {
    let client = new_client()?;
    let _ = client.get(MAIN).send().await;
    let page = client
        .get(AUTH)
        .query(&[("client_id", CLIENT_ID), ("response_type", "code"), ("redirect_uri", REDIRECT), ("scope", "openid profile email")])
        .send()
        .await
        .map_err(net)?;
    let landed = page.url().to_string();
    let html = page.text().await.map_err(net)?;
    match parse_login_form(&html) {
        None => {
            // Already signed in (session cookie still valid) — accept if a search works.
            if !landed.starts_with(AUTH_HOST) && search_ok(&client).await {
                return Ok(client);
            }
            return Err("The DGT sign-in page did not look as expected. The portal may have changed or be down.".into());
        }
        Some((action, mut fields)) => {
            fields.retain(|(k, _)| k != "username" && k != "password");
            fields.push(("username".into(), user.to_string()));
            fields.push(("password".into(), password.to_string()));
            let res = client.post(&action).header("Origin", AUTH_HOST).form(&fields).send().await.map_err(net)?;
            let final_url = res.url().to_string();
            let body = res.text().await.unwrap_or_default();
            if final_url.starts_with(AUTH_HOST) && parse_login_form(&body).is_some() {
                let lower = body.to_ascii_lowercase();
                if lower.contains("verify") && lower.contains("email") {
                    return Err("DGT says the account's email address is not confirmed yet. Open the confirmation email from DGT first.".into());
                }
                return Err("DGT did not accept the email or password.".into());
            }
            if !search_ok(&client).await {
                return Err("Signed in to DGT, but the data search did not answer. Try again in a minute.".into());
            }
            Ok(client)
        }
    }
}

async fn search_ok(client: &Client) -> bool {
    let body = r#"{"bbox":[-7.66,39.198,-7.659,39.199],"collections":["MDT-2m"],"limit":1}"#;
    match client.post(SEARCH).header("Content-Type", "application/json").header("Accept", "application/json").body(body).send().await {
        Ok(r) => {
            let ok = r.status().is_success() && !r.url().as_str().starts_with(AUTH_HOST);
            ok && r.text().await.map(|t| t.trim_start().starts_with('{')).unwrap_or(false)
        }
        Err(_) => false,
    }
}

/// A signed-in client for this account (reuses the current session while it is fresh).
async fn client_for(user: &str, password: &str, fresh: bool) -> Result<Client, String> {
    if !fresh {
        if let Some(s) = SESSION.lock().unwrap().as_ref() {
            if s.user == user && s.at.elapsed() < SESSION_MAX {
                return Ok(s.client.clone());
            }
        }
    }
    let client = login(user, password).await?;
    *SESSION.lock().unwrap() = Some(Session { client: client.clone(), user: user.to_string(), at: Instant::now() });
    Ok(client)
}

/// Sign in (or confirm the current session works).
pub async fn check_login(user: &str, password: &str) -> Result<(), String> {
    client_for(user, password, true).await.map(|_| ())
}

/// STAC search: tiles of one collection (e.g. "MDS-2m") touching a lon/lat box. Returns the JSON text.
pub async fn search(user: &str, password: &str, bbox: [f64; 4], collection: &str) -> Result<String, String> {
    let body = serde_json::json!({ "bbox": bbox, "collections": [collection], "limit": 200 }).to_string();
    for attempt in 0..2 {
        let client = client_for(user, password, attempt > 0).await?;
        let r = client
            .post(SEARCH)
            .header("Content-Type", "application/json")
            .header("Accept", "application/json")
            .body(body.clone())
            .send()
            .await
            .map_err(net)?;
        let status = r.status();
        let bounced = r.url().as_str().starts_with(AUTH_HOST) || r.url().as_str().contains("/login");
        let text = r.text().await.map_err(net)?;
        if status.is_success() && !bounced && text.trim_start().starts_with('{') {
            return Ok(text);
        }
        if attempt == 1 {
            return Err(format!("The DGT data search failed (HTTP {}).", status.as_u16()));
        }
    }
    unreachable!()
}

fn is_tiff(b: &[u8]) -> bool {
    b.len() > 8 && (b.starts_with(b"II*\0") || b.starts_with(b"MM\0*") || b.starts_with(b"II+\0") || b.starts_with(b"MM\0+"))
}

/// Download one tile (GeoTIFF bytes). Signs in again once if the session has lapsed.
pub async fn download(user: &str, password: &str, url: &str) -> Result<Vec<u8>, String> {
    for attempt in 0..2 {
        let client = client_for(user, password, attempt > 0).await?;
        let r = client.get(url).send().await.map_err(net)?;
        let status = r.status();
        let bounced = r.url().as_str().starts_with(AUTH_HOST) || r.url().as_str().contains("/login");
        let bytes = r.bytes().await.map_err(net)?;
        if status.is_success() && !bounced && is_tiff(&bytes) {
            return Ok(bytes.to_vec());
        }
        if attempt == 1 {
            return Err(format!("A DGT tile could not be downloaded (HTTP {}).", status.as_u16()));
        }
    }
    unreachable!()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_keycloak_form() {
        let html = r#"<html><body><form id="kc-form-login" onsubmit="login.disabled = true; return true;" action="https://auth.cdd.dgterritorio.gov.pt/realms/dgterritorio/login-actions/authenticate?session_code=abc&amp;execution=x-1&amp;client_id=aai-oidc-dgt&amp;tab_id=T1" method="post">
          <input tabindex="1" id="username" class="pf-c-form-control" name="username" value="" type="text" autofocus autocomplete="off" />
          <input tabindex="2" id="password" class="pf-c-form-control" name="password" type="password" autocomplete="off" />
          <input type="hidden" id="id-hidden-input" name="credentialId" value=""/>
          <input class="pf-c-button" name="login" id="kc-login" type="submit" value="Sign In"/>
        </form></body></html>"#;
        let (action, fields) = parse_login_form(html).unwrap();
        assert_eq!(action, "https://auth.cdd.dgterritorio.gov.pt/realms/dgterritorio/login-actions/authenticate?session_code=abc&execution=x-1&client_id=aai-oidc-dgt&tab_id=T1");
        assert_eq!(fields, vec![("credentialId".to_string(), "".to_string())]);
    }

    #[test]
    fn relative_action_and_no_form() {
        let html = "<form method='post' action='/realms/x/login?a=1&amp;b=2'><input type='password' name='password'><input type='hidden' name='k' value='v'></form>";
        let (action, fields) = parse_login_form(html).unwrap();
        assert_eq!(action, "https://auth.cdd.dgterritorio.gov.pt/realms/x/login?a=1&b=2");
        assert_eq!(fields, vec![("k".to_string(), "v".to_string())]);
        assert!(parse_login_form("<form action='/search'><input name='q'></form>").is_none());
    }

    #[test]
    fn tiff_magic() {
        assert!(is_tiff(b"II*\0\x08\0\0\0\0\0"));
        assert!(!is_tiff(b"<html><body>"));
    }
}
