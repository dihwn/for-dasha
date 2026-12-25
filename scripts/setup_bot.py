#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Automates @BotFather setup via the user's pre-authorized Telethon session:
1. /newbot -> creates bot, extracts username & token (never printed!)
2. /setinline -> enables inline mode with placeholder "Для тебя"
3. /newapp -> registers Direct Link Mini App with short name "open"
Saves token & metadata to scripts/bot_secrets.json (gitignored).
"""

import os
import re
import sys
import json
import time
import asyncio
import secrets

SCRIPTS_DIR = r"C:\Users\gamet\.gemini\config\skills\telegram\scripts"
sys.path.insert(0, SCRIPTS_DIR)
from tg_common import get_client  # noqa: E402

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SECRETS_PATH = os.path.join(PROJECT_ROOT, "scripts", "bot_secrets.json")
PREVIEW_PNG = os.path.join(PROJECT_ROOT, "screenshots", "bot_preview_640x360.png")
APP_URL = os.environ.get("APP_URL", "https://dihwn.github.io/for-dasha/")
APP_SHORT_NAME = "open"
BOT_DISPLAY_NAME = "Для Даши"
CANDIDATE_USERNAMES = [
    "for_dasha_sakura_bot",
    "dasha_sakura_gift_bot",
    "for_dasha_2026_bot",
    "sakura_for_dasha_bot",
    f"for_dasha_{secrets.token_hex(2)}_bot",
]


def redact(text: str, token: str = "") -> str:
    if token:
        text = text.replace(token, "[REDACTED_TOKEN]")
    return re.sub(r"\b\d{8,12}:[A-Za-z0-9_-]{30,50}\b", "[REDACTED_TOKEN]", text)


async def wait_reply(client, bf, prev_id: int, timeout: float = 15.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        msgs = await client.get_messages(bf, limit=4)
        for m in msgs:
            if not m.out and m.id > prev_id:
                return m
        await asyncio.sleep(0.7)
    raise TimeoutError("Timed out waiting for BotFather reply")


async def send_and_wait(client, bf, text: str, file_path: str = None, timeout: float = 18.0):
    if file_path:
        sent = await client.send_file(bf, file_path, force_document=False)
    else:
        sent = await client.send_message(bf, text)
    return await wait_reply(client, bf, sent.id, timeout=timeout)


async def main():
    if not os.path.exists(PREVIEW_PNG):
        print(f"[-] Preview PNG not found: {PREVIEW_PNG}")
        return 1

    client = get_client()
    await client.connect()
    if not await client.is_user_authorized():
        print("[-] Telegram session is not authorized.")
        await client.disconnect()
        return 1

    try:
        bf = await client.get_input_entity("BotFather")

        # Cancel any stale conversation state
        await send_and_wait(client, bf, "/cancel")
        await asyncio.sleep(0.4)

        # Load existing secrets if re-running /newapp only
        existing = {}
        if os.path.exists(SECRETS_PATH):
            with open(SECRETS_PATH, "r", encoding="utf-8") as f:
                existing = json.load(f)

        bot_username = existing.get("bot_username")
        bot_token = existing.get("bot_token")

        if not bot_token or not bot_username:
            # Step 1: /newbot
            r = await send_and_wait(client, bf, "/newbot")
            print("[BF /newbot]:", redact(r.text))
            r = await send_and_wait(client, bf, BOT_DISPLAY_NAME)
            print("[BF name]:", redact(r.text))

            created = False
            for uname in CANDIDATE_USERNAMES:
                r = await send_and_wait(client, bf, uname)
                print(f"[BF username {uname}]:", redact(r.text))
                m = re.search(r"(\d{8,12}:[A-Za-z0-9_-]{30,50})", r.text)
                if m:
                    bot_token = m.group(1)
                    bot_username = uname
                    created = True
                    break
                if "already taken" in r.text.lower() or "sorry" in r.text.lower():
                    continue
                break

            if not created:
                print("[-] Could not create bot with candidate usernames.")
                return 1

            webhook_secret = secrets.token_hex(24)
            data = {
                "bot_username": bot_username,
                "bot_token": bot_token,
                "webhook_secret": webhook_secret,
                "app_url": APP_URL,
                "app_short_name": APP_SHORT_NAME,
                "mini_app_link": f"https://t.me/{bot_username}/{APP_SHORT_NAME}",
            }
            with open(SECRETS_PATH, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
            print(f"[+] Created bot @{bot_username}, secrets saved (token redacted).")
        else:
            print(f"[*] Reusing existing bot @{bot_username}")

        # Step 2: /setinline
        r = await send_and_wait(client, bf, "/setinline")
        print("[BF /setinline]:", redact(r.text, bot_token))
        r = await send_and_wait(client, bf, f"@{bot_username}")
        print("[BF inline bot]:", redact(r.text, bot_token))
        if "placeholder" in r.text.lower() or "inline" in r.text.lower():
            r = await send_and_wait(client, bf, "Для тебя")
            print("[BF inline placeholder]:", redact(r.text, bot_token))

        # Step 3: /newapp (Direct Link Mini App)
        await asyncio.sleep(0.5)
        r = await send_and_wait(client, bf, "/newapp")
        print("[BF /newapp]:", redact(r.text, bot_token))

        r = await send_and_wait(client, bf, f"@{bot_username}")
        print("[BF newapp bot]:", redact(r.text, bot_token))

        # Title
        r = await send_and_wait(client, bf, "Для Даши")
        print("[BF newapp title]:", redact(r.text, bot_token))

        # Description
        r = await send_and_wait(client, bf, "Небольшой сюрприз")
        print("[BF newapp desc]:", redact(r.text, bot_token))

        # Photo 640x360
        r = await send_and_wait(client, bf, "", file_path=PREVIEW_PNG, timeout=25.0)
        print("[BF newapp photo]:", redact(r.text, bot_token))

        # GIF -> /empty
        if "gif" in r.text.lower() or "demo" in r.text.lower() or "/empty" in r.text.lower():
            r = await send_and_wait(client, bf, "/empty")
            print("[BF newapp gif]:", redact(r.text, bot_token))

        # Web App URL
        r = await send_and_wait(client, bf, APP_URL)
        print("[BF newapp url]:", redact(r.text, bot_token))

        # Short name
        r = await send_and_wait(client, bf, APP_SHORT_NAME)
        print("[BF newapp short name]:", redact(r.text, bot_token))

        # Confirm URL inside BotFather's final response
        print(f"[+] Direct Link: https://t.me/{bot_username}/{APP_SHORT_NAME}")
        return 0
    finally:
        await client.disconnect()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
