export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === 'GET' && (url.pathname === '/health' || url.pathname === '/')) {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8' }
      });
    }

    if (request.method !== 'POST' || url.pathname !== '/webhook') {
      return new Response('Not Found', { status: 404 });
    }

    // Verify Telegram webhook secret token header
    const secretHeader = request.headers.get('X-Telegram-Bot-Api-Secret-Token');
    if (env.WEBHOOK_SECRET && secretHeader !== env.WEBHOOK_SECRET) {
      return new Response('Unauthorized', { status: 401 });
    }

    let update;
    try {
      update = await request.json();
    } catch {
      return new Response('Bad Request', { status: 400 });
    }

    const miniAppUrl = env.MINI_APP_LINK;
    const apiBase = `https://api.telegram.org/bot${env.BOT_TOKEN}`;

    const tasks = [];

    if (update.inline_query && update.inline_query.id) {
      const payload = {
        inline_query_id: update.inline_query.id,
        cache_time: 10,
        is_personal: false,
        results: [
          {
            type: 'article',
            id: 'for_dasha_open_1',
            title: 'Для тебя',
            description: 'Открыть',
            input_message_content: {
              message_text: 'Для тебя'
            },
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: 'Открыть',
                    url: miniAppUrl
                  }
                ]
              ]
            }
          }
        ]
      };

      tasks.push(
        fetch(`${apiBase}/answerInlineQuery`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            console.error(JSON.stringify({ event: 'answerInlineQuery_error', status: res.status, data }));
          }
        })
      );
    }

    if (update.message && update.message.chat && typeof update.message.text === 'string') {
      const text = update.message.text.trim();
      if (text.startsWith('/start')) {
        const payload = {
          chat_id: update.message.chat.id,
          text: 'Для тебя',
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: 'Открыть',
                  url: miniAppUrl
                }
              ]
            ]
          }
        };
        tasks.push(
          fetch(`${apiBase}/sendMessage`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload)
          }).then(async (res) => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.ok) {
              console.error(JSON.stringify({ event: 'sendMessage_error', status: res.status, data }));
            }
          })
        );
      }
    }

    if (tasks.length > 0) {
      ctx.waitUntil(Promise.all(tasks));
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    });
  }
};
