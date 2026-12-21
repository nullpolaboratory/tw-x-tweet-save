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
 *   応答: { __xpcb: 'res', reqId, url, cardUrl, expanded, article, articleExtras }
 *         url      : id に対応する引用元URL(無ければ null)
 *         cardUrl  : card:true のとき、id に対応するカードの元URL(無ければ null)
 *         expanded : { t.coのURL: 元のURL }(見つかったものだけ)
 *         article  : article を指定したとき、そのツイートの記事データ(markdown.js が読む形。無ければ null)
 *         articleExtras : article があるとき { postText: 記事のポスト自身の本文, embedded: { 投稿ID: 埋め込みポストの情報 } }(新UIのみ。無ければ空)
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
    const MAX_TWEET_INFO_ENTRIES = 400;
    // 旧UIは /i/api/graphql/、新UIは https://api.x.com/graphql/ に届く。両方に合うよう /graphql/ で見る
    const GRAPHQL_RE = /\/graphql\//;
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
    // ツイートID(rest_id) -> 投稿者・本文(新UIのみ。記事に埋め込まれたポストや、記事のポスト自身の本文に使う)
    const tweetInfoMap = new Map();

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
            // 旧UIは legacy.entities.urls、新UIはツイート直下の url_entities に、t.co と元のURLの対応がある
            const candidates = [tweet.legacy && tweet.legacy.entities && tweet.legacy.entities.urls, tweet.url_entities];
            for (let k = 0; k < candidates.length && !expanded; k++) {
                const urls = candidates[k];
                if (!Array.isArray(urls)) continue;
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
    // 旧UIの通信は entityMap / mediaItems / mediaId / tweetId のように「単語をつなげて大文字にする」表記、
    // 新UIの通信は entity_map / media_items / media_id / tweet_id のように「_ でつなぐ」表記。
    // markdown.js は旧UIの表記で読むので、ここで旧UIの表記にそろえる(両方に対応)。
    function normalizeEntityData(data) {
        data = data || {};
        const items = data.mediaItems || data.media_items;
        const normalized = Object.assign({}, data);
        if (Array.isArray(items)) {
            normalized.mediaItems = items.map((item) => ({ mediaId: item.mediaId != null ? item.mediaId : item.media_id }));
        }
        const tweetId = data.tweetId != null ? data.tweetId : data.tweet_id;
        if (tweetId != null) normalized.tweetId = tweetId;
        return normalized;
    }

    function reduceArticle(a) {
        const cs = a && a.content_state;
        if (!cs || !Array.isArray(cs.blocks)) return null;

        const entityMap = [];
        const em = cs.entityMap || cs.entity_map;
        if (Array.isArray(em)) {
            for (const item of em) {
                if (item && item.value) {
                    entityMap.push({ key: String(item.key), type: item.value.type, data: normalizeEntityData(item.value.data) });
                }
            }
        } else if (em && typeof em === 'object') {
            for (const key of Object.keys(em)) {
                const v = em[key];
                if (v) entityMap.push({ key: String(key), type: v.type, data: normalizeEntityData(v.data) });
            }
        }

        const blocks = cs.blocks.map((b) => ({
            type: b.type,
            text: typeof b.text === 'string' ? b.text : '',
            inlineStyleRanges: (b.inlineStyleRanges || b.inline_style_ranges || []).map((r) => ({ offset: r.offset, length: r.length, style: r.style })),
            entityRanges: (b.entityRanges || b.entity_ranges || []).map((r) => ({ offset: r.offset, length: r.length, key: r.key }))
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

        // カバー画像。旧UIは cover_media、新UIは cover_media_results.result
        let cover = null;
        const coverMedia = a.cover_media || (a.cover_media_results && a.cover_media_results.result);
        const ci = coverMedia && coverMedia.media_info;
        if (ci && typeof ci.original_img_url === 'string') cover = { url: ci.original_img_url };

        return { title: typeof a.title === 'string' ? a.title : '', cover: cover, blocks: blocks, entityMap: entityMap, media: media };
    }

    // 新UIのツイートから、投稿者と本文を控える。
    // 新UIは、本文が details.full_text(長文は note_tweet)、投稿者が core.user_results.result.core にある。
    // full_text は < > & が &lt; &gt; &amp; になっており、display_text_range の範囲だけが画面に表示される本文
    // (末尾の画像のt.coなどは範囲の外)。範囲の数え方は、文字(コードポイント)単位。
    function collectTweetInfo(o) {
        const details = o.details;
        if (!details || typeof details.full_text !== 'string') return;
        const result = o.core && o.core.user_results && o.core.user_results.result;
        const user = result && result.core;
        if (!user || typeof user.screen_name !== 'string') return;

        let text;
        const note = o.note_tweet && o.note_tweet.note_tweet_results && o.note_tweet.note_tweet_results.result;
        if (note && typeof note.text === 'string') {
            text = note.text; // 長文。こちらは、エスケープされていない全文
        } else {
            let chars = Array.from(details.full_text);
            const range = details.display_text_range;
            if (Array.isArray(range) && range.length === 2) chars = chars.slice(range[0], range[1]);
            text = chars.join('').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        }
        remember(tweetInfoMap, MAX_TWEET_INFO_ENTRIES, o.rest_id, {
            username: user.screen_name,
            displayName: typeof user.name === 'string' ? user.name : '',
            text: text
        });
    }

    // 本文中の t.co を、分かっているものだけ元のURLにする
    function expandTcoInText(text) {
        return text.replace(/https:\/\/t\.co\/[A-Za-z0-9]+/g, (t) => tcoMap.get(t) || t);
    }

    // 記事のポスト自身の本文(記事へのリンクは除く)。無ければ空文字
    function articlePostText(tweetId) {
        const info = tweetInfoMap.get(tweetId);
        if (!info) return '';
        const withoutArticleLink = info.text.replace(/https:\/\/t\.co\/[A-Za-z0-9]+/g, (t) => {
            const expanded = tcoMap.get(t);
            return expanded && /^https?:\/\/(?:x|twitter)\.com\/i\/article\//.test(expanded) ? '' : t;
        });
        return expandTcoInText(withoutArticleLink).trim();
    }

    // 記事に埋め込まれたポスト(TWEET)の情報。投稿IDごと。分かっているものだけ
    function articleEmbedded(article) {
        const result = {};
        for (const entity of (article.entityMap || [])) {
            if (!entity || entity.type !== 'TWEET' || !entity.data || entity.data.tweetId == null) continue;
            const id = String(entity.data.tweetId);
            const info = tweetInfoMap.get(id);
            if (!info) continue;
            result[id] = {
                url: `https://x.com/${info.username}/status/${id}`,
                displayName: info.displayName,
                username: '@' + info.username,
                text: expandTcoInText(info.text)
            };
        }
        return result;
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
            if (typeof o.rest_id === 'string' && o.details) collectTweetInfo(o);
            // 記事のあるツイート(本文は ツイート.article.article_results.result.content_state)
            // 新UIの記事の通信(ArticleByTweetId)は、投稿IDがツイート自身ではなく、1つ外側の枠(rest_id と result を持つ)にある
            if (typeof o.rest_id === 'string') {
                const owner = o.article ? o : (o.result && typeof o.result === 'object' && o.result.article ? o.result : null);
                const articleResult = owner && owner.article.article_results && owner.article.article_results.result;
                if (articleResult) {
                    const reduced = reduceArticle(articleResult);
                    if (reduced) remember(articleMap, MAX_ARTICLE_ENTRIES, o.rest_id, reduced);
                }
            }

            for (const key in o) {
                const v = o[key];
                if (!v || typeof v !== 'object') continue;
                // urls(旧UIの entities.urls / note_tweet の entity_set.urls など)と、新UIの url_entities
                if ((key === 'urls' || key === 'url_entities') && Array.isArray(v)) registerUrls(v);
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
                && text.indexOf('content_state') === -1 && text.indexOf('"details"') === -1) return;
            scan(JSON.parse(text));
        } catch (e) {
            // 無視(元の通信には影響させない)
        }
    }

    // ---- 初回読み込みのデータ(HTMLに埋め込まれたJSON)を読む仕組み ----
    // (x_video_dl と x_post_copy_save で同じ内容。どちらも同じページ(MAIN world)で動くので、
    //  先に動いたほうだけが仕掛け、もう一方は聞き役として登録するだけにする)
    //
    // 新UIは、最初に開いたページのデータを通信(fetch)ではなく、HTMLの <script> に埋め込んで届ける。
    // 中身は、ページ自身が $R.tsr(配列)に代入していく { kind: 0, value: '{"data":…}' } の value(JSON文字列)。
    // この代入を横から見て、JSONの文字列を聞き役に渡す。ページの動作は変えない。
    // 失敗してもページに影響しないよう、すべて try/catch で包む。
    function subscribeEmbeddedData(listener) {
        try {
            let hub = window.__xextEmbeddedHub;
            if (hub) {
                hub.listeners.push(listener);
                return;
            }
            hub = { listeners: [listener], seen: new WeakSet() };
            window.__xextEmbeddedHub = hub;

            const notify = (entry) => {
                try {
                    if (!entry || typeof entry !== 'object' || typeof entry.value !== 'string') return;
                    const text = entry.value;
                    // '{"data":' で始まるものだけ(通信のレスポンス本文と同じ形)
                    if (text.charCodeAt(0) !== 123 || text.indexOf('"data"') < 0 || text.indexOf('"data"') > 3) return;
                    if (hub.seen.has(entry)) return;
                    hub.seen.add(entry);
                    hub.listeners.forEach((fn) => {
                        try { fn(text); } catch (e) { /* 無視 */ }
                    });
                } catch (e) {
                    // 無視
                }
            };

            // 配列への代入(= $R.tsr[n] = …)を見張る。すでに入っている分も渡す
            const watch = (arr) => {
                if (!arr || typeof arr !== 'object') return arr;
                try {
                    for (let i = 0; i < arr.length; i++) notify(arr[i]);
                } catch (e) {
                    // 無視
                }
                return new Proxy(arr, {
                    set(target, key, value) {
                        const ok = Reflect.set(target, key, value);
                        notify(value);
                        return ok;
                    }
                });
            };

            const existing = window.$R;
            const holder = (existing && typeof existing === 'object') ? existing : {};
            let tsr = watch(holder.tsr);
            Object.defineProperty(holder, 'tsr', {
                configurable: true,
                enumerable: true,
                get() { return tsr; },
                set(value) { tsr = watch(value); }
            });
            if (!existing) {
                // ページが (self.$R = self.$R || {})["tsr"] = [] と書くので、$R は先に用意しておく。
                // 代入されたものは、用意したオブジェクトに取り込む。
                Object.defineProperty(window, '$R', {
                    configurable: true,
                    enumerable: true,
                    get() { return holder; },
                    set(value) {
                        if (value && value !== holder && typeof value === 'object') {
                            for (const key of Object.keys(value)) holder[key] = value[key];
                        }
                    }
                });
            }
        } catch (e) {
            // 無視(仕掛けに失敗しても、通信の傍受は動く)
        }
    }

    // 初回読み込みのデータ(新UI)も、通信のレスポンスと同じように読む
    subscribeEmbeddedData(handleText);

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
        // 記事のポスト自身の本文と、記事に埋め込まれたポストの情報(新UIのみ。無ければ空)
        const articleExtras = article
            ? { postText: articlePostText(String(data.article)), embedded: articleEmbedded(article) }
            : null;

        window.postMessage({ __xpcb: 'res', reqId: data.reqId, url: url, cardUrl: cardUrl, expanded: expanded, article: article, articleExtras: articleExtras }, location.origin);
    });
})();
