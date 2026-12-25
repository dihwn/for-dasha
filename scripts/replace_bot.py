#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Replaces @for_dasha_sakura_bot with a new spoiler-free "Secret" bot via @BotFather:
1. /deletebot -> deletes @for_dasha_sakura_bot
2. /newbot -> creates "Secret" bot with a secret-themed username
3. /setinline -> enables inline mode with placeholder "Secret"
4. /newapp -> registers Direct Link Mini App "open" with spoiler-free 640x360 preview
Saves new credentials to gitignored scripts/bot_secrets.json (never prints tokens!).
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
PREVIEW_PNG = os.path.join(PROJECT_ROOT, "screenshots", "secret_preview_640x360.png")
OLD_BOT_USERNAME = "for_dasha_sakura_bot"
APP_URL = "https://dihwn.github.io/for-dasha/"
APP_SHORT_NAME = "open"
BOT_DISPLAY_NAME = "Secret"
CANDIDATE_USERNAMES = [
    "secret_open_box_bot",
    "my_secret_note_bot",
    "little_secret_box_bot",
    "keep_secret_open_bot",
    "secret_vault_open_bot",
    f"secret_{secrets.token_hex(2)}_bot",
]


def redact(text: str, token: str = "") -> str:
    if token:
        text = text.replace(token, "[REDACTED_TOKEN]")
    return re.sub(r"\b\d{8,12}:[A-Za-z0-9_-]{30,50}\b", "[REDACTED_TOKEN]", text)


async def wait_reply(client, bf, prev_id: int, timeout: float = 18.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        msgs = await client.get_messages(bf, limit=4)
        for m in msgs:
            if not m.out and m.id > prev_id:
                return m
        await asyncio.sleep(0.7)
    raise TimeoutError("Timed out waiting for BotFather reply")


async def send_and_wait(client, bf, text: str, file_path: str = None, timeout: float = 20.0):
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
        await send_and_wait(client, bf, "/cancel")
        await asyncio.sleep(0.4)

        # Step 1: Delete old bot
        r = await send_and_wait(client, bf, "/deletebot")
        print("[BF /deletebot]:", redact(r.text))
        r = await send_and_wait(client, bf, f"@{OLD_BOT_USERNAME}")
        print("[BF delete select]:", redact(r.text))
        if "invalid" in r.text.lower() or "no bots" in r.text.lower() or "can't find" in r.text.lower():
            print(f"[!] Old bot @{OLD_BOT_USERNAME} not found or already deleted; continuing.")
            await send_and_wait(client, bf, "/cancel")
        else:
            r = await send_and_wait(client, bf, "Yes, I am totally sure.")
            print("[BF delete confirm]:", redact(r.text))
            if "done" not in r.text.lower() and "deleted" not in r.text.lower():
                print("[-] Deletion was NOT confirmed by BotFather! Aborting to re-plan.")
                return 2

        await asyncio.sleep(0.6)

        # Step 2: Create new Secret bot
        r = await send_and_wait(client, bf, "/newbot")
        print("[BF /newbot]:", redact(r.text))
        r = await send_and_wait(client, bf, BOT_DISPLAY_NAME)
        print("[BF name]:", redact(r.text))

        bot_username = None
        bot_token = None
        for uname in CANDIDATE_USERNAMES:
            r = await send_and_wait(client, bf, uname)
            print(f"[BF username {uname}]:", redact(r.text))
            m = re.search(r"(\d{8,12}:[A-Za-z0-9_-]{30,50})", r.text)
            if m:
                bot_token = m.group(1)
                bot_username = uname
                break
            if "already taken" in r.text.lower() or "sorry" in r.text.lower():
                continue
            break

        if not bot_token or not bot_username:
            print("[-] Failed to create new Secret bot.")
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
        print(f"[+] Created @{bot_username}, secrets saved (token redacted).")

        # Step 3: Enable Inline Mode
        r = await send_and_wait(client, bf, "/setinline")
        print("[BF /setinline]:", redact(r.text, bot_token))
        r = await send_and_wait(client, bf, f"@{bot_username}")
        print("[BF inline select]:", redact(r.text, bot_token))
        r = await send_and_wait(client, bf, "Secret")
        print("[BF inline placeholder]:", redact(r.text, bot_token))

        # Step 4: Register Direct Link Mini App
        await asyncio.sleep(0.5)
        r = await send_and_wait(client, bf, "/newapp")
        print("[BF /newapp]:", redact(r.text, bot_token))
        r = await send_and_wait(client, bf, f"@{bot_username}")
        print("[BF newapp select]:", redact(r.text, bot_token))
        r = await send_and_wait(client, bf, "Secret")
        print("[BF newapp title]:", redact(r.text, bot_token))
        r = await send_and_wait(client, bf, "Secret")
        print("[BF newapp desc]:", redact(r.text, bot_token))
        r = await send_and_wait(client, bf, "", file_path=PREVIEW_PNG, timeout=25.0)
        print("[BF newapp photo]:", redact(r.text, bot_token))
        if "gif" in r.text.lower() or "demo" in r.text.lower() or "/empty" in r.text.lower():
            r = await send_and_wait(client, bf, "/empty")
            print("[BF newapp gif]:", redact(r.text, bot_token))
        r = await send_and_wait(client, bf, APP_URL)
        print("[BF newapp url]:", redact(r.text, bot_token))
        r = await send_and_wait(client, bf, APP_SHORT_NAME)
        print("[BF newapp short name]:", redact(r.text, bot_token))

        print(f"[+] New Direct Link: https://t.me/{bot_username}/{APP_SHORT_NAME}")
        return 0
    finally:
        await client.disconnect()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
