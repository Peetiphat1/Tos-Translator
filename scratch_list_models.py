import os
import requests
import json

def _load_env(path: str = ".env") -> None:
    try:
        with open(path, encoding="utf-8") as _f:
            for _line in _f:
                _line = _line.strip()
                if not _line or _line.startswith("#") or "=" not in _line:
                    continue
                _key, _, _val = _line.partition("=")
                _key = _key.strip()
                _val = _val.strip().strip('"').strip("'")
                if _key and _key not in os.environ:
                    os.environ[_key] = _val
    except FileNotFoundError:
        pass

_load_env("c:/NLP Project/Web/.env")
api_key = os.environ.get("API_KEY")

headers = {
    "Authorization": f"Bearer {api_key}"
}
url = "https://api.opentyphoon.ai/v1/models"
try:
    resp = requests.get(url, headers=headers)
    resp.raise_for_status()
    data = resp.json()
    for model in data.get("data", []):
        print(model.get("id"))
except Exception as e:
    print(f"Error fetching models: {e}")
    try:
        print(resp.text)
    except:
        pass
