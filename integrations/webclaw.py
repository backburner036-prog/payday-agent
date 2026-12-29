"""Webclaw web-extraction integration for Payday Agent research tasks.

Usage:
    WEBCLAW_API_KEY=... python integrations/webclaw.py https://example.com

Calls the hosted Webclaw API (https://webclaw.io) to extract a page as
clean Markdown for the agent research layer. No key is stored in the repo.
"""
import json
import os
import sys
import urllib.request

API = "https://api.webclaw.io/v1/scrape"


def scrape(url: str) -> str:
    key = os.environ["WEBCLAW_API_KEY"]
    req = urllib.request.Request(
        API,
        data=json.dumps({"url": url, "format": "markdown"}).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read())
    return data.get("markdown") or data.get("content") or json.dumps(data)[:4000]


if __name__ == "__main__":
    print(scrape(sys.argv[1])[:4000])
