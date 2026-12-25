#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Verifies that @<bot_username> responds to inline queries with a clean article
and an inline URL button pointing to https://t.me/<bot_username>/open.
"""

import os
import sys
import json
import asyncio

SCRIPTS_DIR = r"C:\Users\gamet\.gemini\config\skills\telegram\scripts"
sys.path.insert(0, SCRIPTS_DIR)
from tg_common import get_client  # noqa: E402

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SECRETS_PATH = os.path.join(PROJECT_ROOT, "scripts", "bot_secrets.json")


async def main():
    with open(SECRETS_PATH, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    bot_username = cfg["bot_username"]
    expected_link = cfg["mini_app_link"]

    client = get_client()
    await client.connect()
    if not await client.is_user_authorized():
        print("[-] Telegram session not authorized.")
        await client.disconnect()
        return 1

    try:
        results = await client.inline_query(bot_username, "")
        print(f"[+] Inline query to @{bot_username} returned {len(results)} result(s).")
        if not results:
            return 1

        ok = False
        for r in results:
            msg = r.message
            msg_text = getattr(msg, "message", None)
            print(f"    Title: {r.title!r} | Description: {r.description!r} | Message: {msg_text!r}")
            reply_markup = getattr(msg, "reply_markup", None)
            if reply_markup and getattr(reply_markup, "rows", None):
                for row in reply_markup.rows:
                    for btn in row.buttons:
                        url = getattr(btn, "url", None)
                        print(f"    Button: text={btn.text!r} type={btn.__class__.__name__} url={url!r}")
                        if url == expected_link:
                            ok = True
        if ok:
            print(f"[+] Verified Direct Link inline button matches {expected_link}")
            return 0
        print(f"[-] Expected button URL {expected_link} not found!")
        return 1
    finally:
        await client.disconnect()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
