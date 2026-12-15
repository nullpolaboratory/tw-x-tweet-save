/*
 * X Post Copy Button - inject.js
 *
 * ページ本体(MAIN world)で document_start に実行される。
 * Xが行うGraphQL通信(fetch / XMLHttpRequest)のレスポンスを読み取り、次の3つの対応表を作る。
 *
 *   1. 引用ツイートのID -> 引用元ツイートのURL
 *      (引用元のURLは画面(DOM)上には存在せず、通信レスポンスにしか含まれないため)
 *   2. 短縮URL(https://t.co/xxxx) -> 元のURL
 *      (レスポンス内の entities.urls などに { url: t.co, expanded_url: 元のURL } の形で入っている)
 *   3. ツイートID -> カード(YouTubeなどの埋め込み)の元のURL
 *      (プレーヤー型のカードは画面(DOM)上にリンク(<a>)が無く、URLが取れないため。
 *       card.legacy.binding_values の card_url(t.co)を、上記2の対応で元のURLに直す)
 *   4. ツイートID -> 記事(Article)の本文データ(マークダウン保存で使う)
 *      (見出し・太字・リンク・コードブロック・画像や動画の位置などを、構造のまま持っている。
 *       画面(DOM)から作るより正確なので、取れたときはこちらを使う)
 *
 * content.js(isolated world)からは window.postMessage で問い合わせを受ける:
 *   要求: { __xpcb: 'req', reqId, id?, card?: true, article?: ツイートID, tco?: [t.coのURL, ...] }
 *   応答: { __xpcb: 'res', reqId, url, cardUrl, expanded, article }
 *         url      : id に対応する引用元URL(無ければ null)
 *         cardUrl  : card:true のとき、id に対応するカードの元URL(無ければ null)
 *         expanded : { t.coのURL: 元のURL }(見つかったものだけ)
 *         article  : article を指定したとき、そのツイートの記事データ(markdown.js が読む形。無ければ null)
 *
 * 失敗しても元の通信には一切影響させない(すべて try/catch で握りつぶす)。
 */
(() => {
    'use strict';

    if (window.__xpcbHooked) return;
    window.__xpcbHooked = true;

    const MAX_QUOTE_ENTRIES = 5000;
    const MAX_CARD_ENTRIES = 5000;
    const MAX_TCO_ENTRIES = 20000;
    const MAX_TCO_PER_REQUEST = 50;
    const MAX_ARTICLE_ENTRIES = 30;   // 記事は大きいので、保持する数を絞る
    const GRAPHQL_RE = /\/i\/api\/graphql\//;
    const PERMALINK_RE = /^https?:\/\/(?:x|twitter)\.com\/([^/\s?#]+)\/status\/(\d+)/;
    const TCO_RE = /^https:\/\/t\.co\/[A-Za-z0-9]+$/;
    const HTTP_URL_RE = /^https?:\/\/\S+$/;

    // 外側ツイートID(rest_id) -> 引用元URL
    const quoteMap = new Map();
    // 短縮URL(t.co) -> 元のURL
    const tcoMap = new Map();
    // ツイートID(rest_id) -> カードの元URL
    const cardMap = new Map();
    // ツイートID(rest_id) -> 記事データ(必要な部分だけに絞ったもの)
    const articleMap = new Map();

    function remember(map, max, key, value) {
        if (map.has(key)) map.delete(key); // 挿入順を更新して古いものから捨てる
        map.set(key, value);
        if (map.size > max) {
            map.delete(map.keys().next().value);
        }
    }

    // twitter.com / x.com どちらでも https://x.com/<user>/status/<id> に統一する
    function normalizePermalink(permalink) {
        if (typeof permalink !== 'string') return null;
        const m = PERMALINK_RE.exec(permalink);
        return m ? `https://x.com/${m[1]}/status/${m[2]}` : null;
    }

    function quoteUrlOf(tweet) {
        const legacy = tweet.legacy;

        // 第1候補: legacy.quoted_status_permalink.expanded(完成形のURL)
        const fromPermalink = normalizePermalink(
            legacy.quoted_status_permalink && legacy.quoted_status_permalink.expanded
        );
        if (fromPermalink) return fromPermalink;

        // 第2候補: quoted_status_result から ユーザー名 と rest_id を組み立てる
        const qr = tweet.quoted_status_result && tweet.quoted_status_result.result;
        const quoted = qr && (qr.tweet || qr); // TweetWithVisibilityResults は .tweet に包まれる
        if (quoted && typeof quoted.rest_id === 'string') {
            const user = quoted.core && quoted.core.user_results && quoted.core.user_results.result;
            const screenName = user && ((user.core && user.core.screen_name) || (user.legacy && user.legacy.screen_name));
            if (screenName) return `https://x.com/${screenName}/status/${quoted.rest_id}`;
        }
        return null;
    }

    // "urls" 配列( entities.urls / note_tweet の entity_set.urls など)から t.co の対応を登録する。
    // 画像・動画用の t.co は "media" 配下で別物なので、ここでは対象外。
    function registerUrls(urls) {
        for (let i = 0; i < urls.length; i++) {
            const u = urls[i];
            if (u && typeof u.url === 'string' && typeof u.expanded_url === 'string'
                && TCO_RE.test(u.url) && HTTP_URL_RE.test(u.expanded_url)) {
                remember(tcoMap, MAX_TCO_ENTRIES, u.url, u.expanded_url);
            }
        }
    }

    // カードの card_url(t.co)を取り出す。リンク先を持たないカード(card_url が t.co でないもの)は null。
    function cardTcoOf(tweet) {
        const card = tweet.card;
        const bindings = card && card.legacy && card.legacy.binding_values;
        if (!Array.isArray(bindings)) return null;
        for (let i = 0; i < bindings.length; i++) {
            const b = bindings[i];
            if (b && b.key === 'card_url' && b.value && typeof b.value.string_value === 'string') {
                return TCO_RE.test(b.value.string_value) ? b.value.string_value : null;
            }
        }
        return null;
    }

    // カードの t.co を元のURLに直して登録する(1回の探索がすべて終わってから行う:
    // 同じレスポンス内で t.co の対応が後から見つかっても取りこぼさないため)
    function resolveCards(pending) {
        for (let i = 0; i < pending.length; i++) {
            const tweet = pending[i];
            const tco = cardTcoOf(tweet);
            if (!tco) continue;

            let expanded = null;
            const urls = tweet.legacy && tweet.legacy.entities && tweet.legacy.entities.urls;
            if (Array.isArray(urls)) {
                for (let j = 0; j < urls.length; j++) {
                    const u = urls[j];
                    if (u && u.url === tco && typeof u.expanded_url === 'string') {
                        expanded = u.expanded_url;
                        break;
                    }
                }
            }
            if (!expanded) expanded = tcoMap.get(tco) || null;

            if (expanded && HTTP_URL_RE.test(expanded)) {
                remember(cardMap, MAX_CARD_ENTRIES, tweet.rest_id, expanded);
            }
        }
    }

    // 記事(Article)のデータから、マークダウン化に必要な部分だけを取り出す。
    // 色情報(palette)などは大きいので捨てる。形は markdown.js の入力(記事データ)と同じ。
    // 通信の形が想定と違うときは null を返す(その場合、content.js は画面(DOM)から作る)。
    function reduceArticle(a) {
        const cs = a && a.content_state;
        if (!cs || !Array.isArray(cs.blocks)) return null;

        const entityMap = [];
        const em = cs.entityMap;
        if (Array.isArray(em)) {
            for (const item of em) {
                if (item && item.value) {
                    entityMap.push({ key: String(item.key), type: item.value.type, data: item.value.data || {} });
                }
            }
        } else if (em && typeof em === 'object') {
            for (const key of Object.keys(em)) {
                const v = em[key];
                if (v) entityMap.push({ key: String(key), type: v.type, data: v.data || {} });
            }
        }

        const blocks = cs.blocks.map((b) => ({
            type: b.type,
            text: typeof b.text === 'string' ? b.text : '',
            inlineStyleRanges: (b.inlineStyleRanges || []).map((r) => ({ offset: r.offset, length: r.length, style: r.style })),
            entityRanges: (b.entityRanges || []).map((r) => ({ offset: r.offset, length: r.length, key: r.key }))
        }));

        const media = {};
        for (const m of (Array.isArray(a.media_entities) ? a.media_entities : [])) {
            const info = m && m.media_info;
            if (!info || m.media_id == null) continue;
            if (info.__typename === 'ApiImage' && typeof info.original_img_url === 'string') {
                media[String(m.media_id)] = { kind: 'image', url: info.original_img_url };
            } else if (Array.isArray(info.variants) || info.__typename === 'ApiVideo' || info.__typename === 'ApiGif') {
                media[String(m.media_id)] = { kind: 'video', durationMillis: info.duration_millis };
            }
        }

        let cover = null;
        const ci = a.cover_media && a.cover_media.media_info;
        if (ci && typeof ci.original_img_url === 'string') cover = { url: ci.original_img_url };

        return { title: typeof a.title === 'string' ? a.title : '', cover: cover, blocks: blocks, entityMap: entityMap, media: media };
    }

    // レスポンス全体を探索する。
    // エンドポイント(TweetDetail / HomeTimeline / ...)ごとの構造差に依存しないための汎用探索。
    function scan(root) {
        const stack = [root];
        const pendingCards = [];
        while (stack.length) {
            const o = stack.pop();
            if (!o || typeof o !== 'object') continue;

            if (Array.isArray(o)) {
                for (let i = 0; i < o.length; i++) stack.push(o[i]);
                continue;
            }

            const legacy = o.legacy;
            if (typeof o.rest_id === 'string' && legacy) {
                if (typeof legacy.quoted_status_id_str === 'string') {
                    const url = quoteUrlOf(o);
                    if (url) remember(quoteMap, MAX_QUOTE_ENTRIES, o.rest_id, url);
                }
                if (o.card) pendingCards.push(o);
            }
            // 記事のあるツイート(本文は ツイート.article.article_results.result.content_state)
            if (typeof o.rest_id === 'string' && o.article && o.article.article_results && o.article.article_results.result) {
                const reduced = reduceArticle(o.article.article_results.result);
                if (reduced) remember(articleMap, MAX_ARTICLE_ENTRIES, o.rest_id, reduced);
            }

            for (const key in o) {
                const v = o[key];
                if (!v || typeof v !== 'object') continue;
                if (key === 'urls' && Array.isArray(v)) registerUrls(v);
                stack.push(v);
            }
        }
        resolveCards(pendingCards);
    }

    function handleText(text) {
        try {
            // 引用ツイートも URL情報も記事も含まないレスポンスは、パースせずに即スキップ(負荷対策)
            if (typeof text !== 'string') return;
            if (text.indexOf('quoted_status_id_str') === -1 && text.indexOf('expanded_url') === -1
                && text.indexOf('content_state') === -1) return;
            scan(JSON.parse(text));
        } catch (e) {
            // 無視(元の通信には影響させない)
        }
    }

    function isTarget(url) {
        try {
            return GRAPHQL_RE.test(String(url));
        } catch (e) {
            return false;
        }
    }

    // --- fetch のフック ---
    try {
        const originalFetch = window.fetch;
        window.fetch = function (...args) {
            const promise = originalFetch.apply(this, args);
            try {
                const input = args[0];
                const url = typeof input === 'string' ? input : (input && input.url);
                if (isTarget(url)) {
                    // ページ側が本文を読む前に clone する(then は登録順に実行される)
                    promise.then((res) => res.clone().text()).then(handleText).catch(() => {});
                }
            } catch (e) {
                // 無視
            }
            return promise; // 元のPromiseをそのまま返す
        };
    } catch (e) {
        // 無視
    }

    // --- XMLHttpRequest のフック ---
    try {
        const originalOpen = XMLHttpRequest.prototype.open;
        const originalSend = XMLHttpRequest.prototype.send;

        XMLHttpRequest.prototype.open = function (method, url, ...rest) {
            try {
                this.__xpcbUrl = url;
            } catch (e) {
                // 無視
            }
            return originalOpen.call(this, method, url, ...rest);
        };

        XMLHttpRequest.prototype.send = function (...args) {
            try {
                if (isTarget(this.__xpcbUrl)) {
                    this.addEventListener('load', () => {
                        try {
                            if (this.responseType === '' || this.responseType === 'text') {
                                handleText(this.responseText);
                            } else if (this.responseType === 'json' && this.response) {
                                scan(this.response);
                            }
                        } catch (e) {
                            // 無視
                        }
                    });
                }
            } catch (e) {
                // 無視
            }
            return originalSend.apply(this, args);
        };
    } catch (e) {
        // 無視
    }

    // --- content.js からの問い合わせに応答 ---
    window.addEventListener('message', (event) => {
        if (event.source !== window) return;
        const data = event.data;
        if (!data || data.__xpcb !== 'req' || typeof data.reqId !== 'string') return;

        const hasId = data.id !== undefined && data.id !== null;
        const url = hasId ? (quoteMap.get(String(data.id)) || null) : null;
        const cardUrl = (hasId && data.card === true) ? (cardMap.get(String(data.id)) || null) : null;

        const expanded = {};
        if (Array.isArray(data.tco)) {
            for (const t of data.tco.slice(0, MAX_TCO_PER_REQUEST)) {
                if (typeof t === 'string' && tcoMap.has(t)) expanded[t] = tcoMap.get(t);
            }
        }

        const article = (data.article !== undefined && data.article !== null)
            ? (articleMap.get(String(data.article)) || null)
            : null;

        window.postMessage({ __xpcb: 'res', reqId: data.reqId, url: url, cardUrl: cardUrl, expanded: expanded, article: article }, location.origin);
    });
})();
