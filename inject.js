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
 *   5. ツイートID -> 自動翻訳の翻訳文と原文
 *      (自動翻訳が表示されているとき、画面(DOM)には翻訳文しか無く、原文は通信の内容にしか無いため)
 *   6. ツイートID -> 編集履歴の投稿ID一覧
 *      (各版の日時とアドレスは投稿IDから作れる。本文そのものは保持しない)
 *
 * content.js(isolated world)からは window.postMessage で問い合わせを受ける:
 *   要求: { __xpcb: 'req', reqId, id?, card?: true, article?: ツイートID, tco?: [t.coのURL, ...], translations?: [ツイートID, ...], editHistories?: [ツイートID, ...] }
 *   応答: { __xpcb: 'res', reqId, url, cardUrl, expanded, article, articleExtras, translations, editHistories }
 *         url      : id に対応する引用元URL(無ければ null)
 *         cardUrl  : card:true のとき、id に対応するカードの元URL(無ければ null)
 *         expanded : { t.coのURL: 元のURL }(見つかったものだけ)
 *         article  : article を指定したとき、そのツイートの記事データ(markdown.js が読む形。無ければ null)
 *         articleExtras : article があるとき { postText: 記事のポスト自身の本文, embedded: { 投稿ID: 埋め込みポストの情報 } }(新UIのみ。無ければ空)
 *         translations  : { ツイートID: { translated: 翻訳文, original: 原文 } }(見つかったものだけ)
 *         editHistories : { ツイートID: [初回版ID, ..., 最新版ID] }(編集済みで見つかったものだけ)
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
    const MAX_TRANSLATION_ENTRIES = 1000;
    const MAX_TRANSLATIONS_PER_REQUEST = 10;
    const MAX_EDIT_HISTORY_ENTRIES = 1000;
    const MAX_EDIT_HISTORIES_PER_REQUEST = 10;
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
    // ツイートID(rest_id) -> 自動翻訳の翻訳文と原文(t.co は応答時に元のURLへ直す)
    const translationMap = new Map();
    // ツイートID(rest_id) -> 編集履歴の投稿ID一覧(初回版から最新版の順)
    const editHistoryMap = new Map();
    // レスポンスを読み取った順番。同じ完全さの本文が後から来たら、編集後の新しい本文として扱う。
    let scanGeneration = 0;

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

    function unescapeTweetText(text) {
        return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    }

    function sliceDisplayRange(text, range) {
        let chars = Array.from(text);
        if (Array.isArray(range) && range.length === 2) chars = chars.slice(range[0], range[1]);
        return unescapeTweetText(chars.join(''));
    }

    // 原文と、その完全さの目安を返す。
    // 同じ投稿でも、引用元として現れる形では長文の note_tweet が無く、
    // details.full_text に冒頭だけが入っていることがある。
    // そのため、単に後から来た形で上書きせず、完全な形を優先する。
    // rank: note_tweet=40、通常投稿の全文らしいもの=30、長文の冒頭らしいもの=20、その他=10
    function originalInfoOf(tweet) {
        const note = tweet.note_tweet && tweet.note_tweet.note_tweet_results
            && tweet.note_tweet.note_tweet_results.result;
        if (note && typeof note.text === 'string' && note.text.trim() !== '') {
            return { text: note.text, rank: 40 };
        }

        const details = tweet.details;
        if (details && typeof details.full_text === 'string' && details.full_text.trim() !== '') {
            const text = sliceDisplayRange(details.full_text, details.display_text_range);
            const hasRange = Array.isArray(details.display_text_range)
                && details.display_text_range.length === 2;
            // 長文では details 側が冒頭だけになることがある。280文字前後を超えるものは完全とはみなさない。
            const rank = hasRange ? (Array.from(text).length <= 300 ? 30 : 20) : 10;
            return { text: text, rank: rank };
        }

        const legacy = tweet.legacy;
        if (legacy && typeof legacy.full_text === 'string' && legacy.full_text.trim() !== '') {
            const text = sliceDisplayRange(legacy.full_text, legacy.display_text_range);
            const hasRange = Array.isArray(legacy.display_text_range)
                && legacy.display_text_range.length === 2;
            const rank = hasRange && !/…\s*$/.test(text) ? 30 : 10;
            return { text: text, rank: rank };
        }
        return { text: '', rank: 0 };
    }

    // 候補の本文を採用するか決める。
    // - より完全な形(rank が高い)なら採用する
    // - 同じ完全さで、後のレスポンスから来たものなら、編集後の本文として採用する
    //   (編集で短くなった場合に、古い長い本文を残さないため)
    // - 同じレスポンス内の重複だけは、順序が不定なので長いほうを残す
    function shouldReplaceBody(prevText, prevRank, prevGeneration, text, rank) {
        if (!text) return false;
        if (!prevText || rank > prevRank) return true;
        if (rank < prevRank) return false;
        if (scanGeneration > prevGeneration) return true;
        return text.length > prevText.length;
    }

    // 新UIのツイートから、投稿者と本文を控える。
    // 新UIは、本文が details.full_text(長文は note_tweet)、投稿者が core.user_results.result.core にある。
    function collectTweetInfo(o) {
        const details = o.details;
        if (!details || typeof details.full_text !== 'string') return;
        const result = o.core && o.core.user_results && o.core.user_results.result;
        const user = result && result.core;
        if (!user || typeof user.screen_name !== 'string') return;

        const info = originalInfoOf(o);
        const prev = tweetInfoMap.get(o.rest_id);
        if (prev && !shouldReplaceBody(prev.text, prev.rank || 0, prev.generation || 0, info.text, info.rank)) {
            // 本文は完全なほうを残すが、投稿者情報だけは新しい形で更新する
            remember(tweetInfoMap, MAX_TWEET_INFO_ENTRIES, o.rest_id, {
                username: user.screen_name,
                displayName: typeof user.name === 'string' ? user.name : prev.displayName,
                text: prev.text,
                rank: prev.rank || 0,
                generation: prev.generation || 0
            });
            return;
        }
        remember(tweetInfoMap, MAX_TWEET_INFO_ENTRIES, o.rest_id, {
            username: user.screen_name,
            displayName: typeof user.name === 'string' ? user.name : '',
            text: info.text,
            rank: info.rank,
            generation: scanGeneration
        });
    }

    // 翻訳文と原文を保持する。
    // 以前は「長いほうを残す」だけだったが、それでは編集で短くなった投稿の古い本文が残る。
    // 現在は完全さ(rank)を優先し、同じ完全さなら後のレスポンスのものを新しい本文として採用する。
    function rememberTranslation(tweetId, translated, translatedRank, original, originalRank) {
        const prev = translationMap.get(tweetId) || {
            translated: '', translatedRank: 0, translatedGeneration: 0,
            original: '', originalRank: 0, originalGeneration: 0
        };
        const next = { ...prev };
        if (shouldReplaceBody(prev.translated, prev.translatedRank, prev.translatedGeneration,
            translated, translatedRank)) {
            next.translated = translated;
            next.translatedRank = translatedRank;
            next.translatedGeneration = scanGeneration;
        }
        if (shouldReplaceBody(prev.original, prev.originalRank, prev.originalGeneration,
            original, originalRank)) {
            next.original = original;
            next.originalRank = originalRank;
            next.originalGeneration = scanGeneration;
        }
        if (next.translated === '' && next.original === '') return;
        remember(translationMap, MAX_TRANSLATION_ENTRIES, tweetId, next);
    }

    // 自動翻訳の翻訳文と原文を控える。
    // 新UIの通信では grok_translated_post_with_availability.data.translation に全文、
    // preview_translation に引用枠などで表示される短い翻訳文が入っている。
    function collectTranslation(tweet) {
        const holder = tweet.grok_translated_post_with_availability || tweet.grok_translated_post;
        const data = holder && holder.data;
        if (!data || typeof data.translation !== 'string' || data.translation.trim() === '') return;

        if (data.entities && Array.isArray(data.entities.urls)) registerUrls(data.entities.urls);
        const original = originalInfoOf(tweet);
        rememberTranslation(tweet.rest_id, data.translation, 30, original.text, original.rank);
    }

    // 原文だけでも控える。翻訳文の項目が無い形で投稿が届いても、
    // 画面の翻訳文に原文を付けたり、省略された本文を全文で補ったりできるようにするため。
    function collectOriginal(tweet) {
        const original = originalInfoOf(tweet);
        rememberTranslation(tweet.rest_id, '', 0, original.text, original.rank);
    }

    // 編集履歴の投稿ID一覧を控える。
    // 現在の版では edit_control.edit_control_initial.edit_tweet_ids、
    // 初回版では edit_control.edit_tweet_ids に入る。
    function collectEditHistory(tweet) {
        const control = tweet.edit_control;
        if (!control || typeof control !== 'object') return;
        const raw = Array.isArray(control.edit_tweet_ids)
            ? control.edit_tweet_ids
            : (control.edit_control_initial && control.edit_control_initial.edit_tweet_ids);
        if (!Array.isArray(raw)) return;
        const ids = [];
        for (const value of raw) {
            const id = String(value);
            if (!/^\d+$/.test(id)) return;
            if (!ids.includes(id)) ids.push(id);
        }
        // 自分自身を含まない一覧や、編集されていない単独IDは使わない。
        if (ids.length < 2 || !ids.includes(String(tweet.rest_id))) return;
        // 同じ投稿の複数形で短い・古い一覧が来ても、長い一覧を残す。
        const prev = editHistoryMap.get(String(tweet.rest_id));
        if (prev && prev.length > ids.length) return;
        remember(editHistoryMap, MAX_EDIT_HISTORY_ENTRIES, String(tweet.rest_id), ids);
    }

    function translationFor(tweetId) {
        const info = translationMap.get(String(tweetId));
        const tweetInfo = tweetInfoMap.get(String(tweetId));
        const translated = info ? info.translated : '';
        let original = info ? info.original : '';
        const originalRank = info ? info.originalRank : 0;
        const originalGeneration = info ? info.originalGeneration : 0;
        if (tweetInfo && tweetInfo.text
            && shouldReplaceBody(original, originalRank, originalGeneration,
                tweetInfo.text, tweetInfo.rank || 0)) {
            original = tweetInfo.text;
        }
        if (translated === '' && original === '') return null;
        return {
            translated: expandTcoInText(translated).trim(),
            original: expandTcoInText(original).trim()
        };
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
        scanGeneration++;
        const stack = [root];
        const pendingCards = [];
        while (stack.length) {
            const o = stack.pop();
            if (!o || typeof o !== 'object') continue;

            if (Array.isArray(o)) {
                for (let i = 0; i < o.length; i++) stack.push(o[i]);
                continue;
            }

            // 削除済み・閲覧不可として届いた投稿は、以前に控えた本文を残さない
            const typename = o.__typename || (o.result && o.result.__typename);
            if (typeof o.rest_id === 'string'
                && (typename === 'TweetTombstone' || typename === 'TweetUnavailable')) {
                translationMap.delete(o.rest_id);
                tweetInfoMap.delete(o.rest_id);
                editHistoryMap.delete(o.rest_id);
            }

            const legacy = o.legacy;
            if (typeof o.rest_id === 'string' && legacy) {
                if (typeof legacy.quoted_status_id_str === 'string') {
                    const url = quoteUrlOf(o);
                    if (url) remember(quoteMap, MAX_QUOTE_ENTRIES, o.rest_id, url);
                }
                if (o.card) pendingCards.push(o);
            }
            if (typeof o.rest_id === 'string' && o.edit_control) collectEditHistory(o);
            if (typeof o.rest_id === 'string' && o.details) collectTweetInfo(o);
            if (typeof o.rest_id === 'string' && (o.details || o.note_tweet || legacy)) collectOriginal(o);
            if (typeof o.rest_id === 'string'
                && (o.grok_translated_post_with_availability || o.grok_translated_post)) collectTranslation(o);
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
                && text.indexOf('content_state') === -1 && text.indexOf('"details"') === -1
                && text.indexOf('grok_translated_post') === -1 && text.indexOf('"full_text"') === -1
                && text.indexOf('edit_control') === -1) return;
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
    // 旧形式は $R.tsr(配列)への { kind: 0, value: '{"data":…}' } の代入、
    // 新形式は data-graphql-request-stream のJSON配列を
    // x-web:graphql-request-stream イベントで渡す形。どちらも横から読むだけで、ページの動作は変えない。
    // 失敗してもページに影響しないよう、すべて try/catch で包む。
    function subscribeEmbeddedData(listener) {
        try {
            let hub = window.__xextEmbeddedHub;
            if (hub) {
                hub.listeners.push(listener);
                return;
            }
            hub = { listeners: [listener], seen: new WeakSet(), seenStreamTexts: new Set() };
            window.__xextEmbeddedHub = hub;

            const notifyText = (text) => {
                // '{"data":' で始まるものだけ(通信のレスポンス本文と同じ形)
                if (typeof text !== 'string' || text.charCodeAt(0) !== 123
                    || text.indexOf('"data"') < 0 || text.indexOf('"data"') > 3) return;
                hub.listeners.forEach((fn) => {
                    try { fn(text); } catch (e) { /* 無視 */ }
                });
            };

            const notify = (entry) => {
                try {
                    if (!entry || typeof entry !== 'object' || typeof entry.value !== 'string') return;
                    if (hub.seen.has(entry)) return;
                    hub.seen.add(entry);
                    notifyText(entry.value);
                } catch (e) {
                    // 無視
                }
            };

            // 新形式: [{ kind: 0, name: 'ArticleByTweetId' },
            //          { kind: 1, result: { kind: 0, value: { data: … } } }, …]
            // ページ自身がイベントで渡し、あとから drain イベントでも同じ文字列を渡すことがあるため、
            // 同じ文字列は1回だけ処理する。preventDefault はしない(ページ側の受け取りを止めない)。
            const notifyStream = (event) => {
                try {
                    const text = event && event.detail;
                    if (typeof text !== 'string' || hub.seenStreamTexts.has(text)) return;
                    if (hub.seenStreamTexts.size > 100) hub.seenStreamTexts.clear();
                    hub.seenStreamTexts.add(text);
                    const entries = JSON.parse(text);
                    if (!Array.isArray(entries)) return;
                    for (const entry of entries) {
                        const value = entry && entry.result && entry.result.value;
                        if (value && typeof value === 'object' && value.data) {
                            notifyText(JSON.stringify(value));
                        }
                    }
                } catch (e) {
                    // 無視
                }
            };
            document.addEventListener('x-web:graphql-request-stream', notifyStream);
            document.addEventListener('x-web:graphql-request-stream-drain', notifyStream);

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

        const translations = {};
        if (Array.isArray(data.translations)) {
            for (const id of data.translations.slice(0, MAX_TRANSLATIONS_PER_REQUEST)) {
                if (typeof id !== 'string' && typeof id !== 'number') continue;
                const info = translationFor(id);
                if (info) translations[String(id)] = info;
            }
        }

        const editHistories = {};
        if (Array.isArray(data.editHistories)) {
            for (const id of data.editHistories.slice(0, MAX_EDIT_HISTORIES_PER_REQUEST)) {
                if (typeof id !== 'string' && typeof id !== 'number') continue;
                const ids = editHistoryMap.get(String(id));
                if (ids) editHistories[String(id)] = ids.slice();
            }
        }

        window.postMessage({ __xpcb: 'res', reqId: data.reqId, url: url, cardUrl: cardUrl, expanded: expanded, article: article, articleExtras: articleExtras, translations: translations, editHistories: editHistories }, location.origin);
    });
})();
