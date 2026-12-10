"""Writes e2e/crypto-vector.json: a sync file sealed with standard PBKDF2-SHA256 + AES-256-GCM,
so CI can prove the Android and Windows apps both open it (they must agree to sync with each other)."""
import base64, hashlib, json, os, unicodedata
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PASS = "Pão-de-Ló 2026 ✓ secret"
PLAIN = json.dumps({"version": 1, "bookmarks": [{"id": "t1", "title": "Crypto test ✓", "url": "https://example.com/", "folder": "", "updated": 1, "deleted": False}]}, ensure_ascii=False)
salt, iv = os.urandom(16), os.urandom(12)
key = hashlib.pbkdf2_hmac("sha256", unicodedata.normalize("NFC", PASS).encode(), salt, 210000, 32)
sealed = AESGCM(key).encrypt(iv, PLAIN.encode(), None)
out = {"version": 2, "cipher": "AES-256-GCM", "kdf": "PBKDF2-SHA256", "iterations": 210000,
       "salt": base64.b64encode(salt).decode(), "iv": base64.b64encode(iv).decode(), "data": base64.b64encode(sealed).decode()}
json.dump({"passphrase": PASS, "plain": PLAIN, "sealed": json.dumps(out)}, open(os.path.join(os.path.dirname(__file__), "e2e", "crypto-vector.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("ok")
