/*
 * X Post Copy Button - markdown.js
 *
 * Xの記事(Article)を、マークダウンに変換する。content.js から使う(isolated world)。
 *
 * 入力は、次の形の「記事データ」(Draft.js の構造とほぼ同じ)。
 * 通信レスポンスから作る場合(inject.js)も、画面(DOM)から作る場合(content.js)も、同じ形にそろえる。
 *
 *   {
 *     title:   '記事のタイトル',
 *     cover:   { url: 'https://pbs.twimg.com/media/xxxx.jpg' } | null,
 *     blocks:  [ { type, text, inlineStyleRanges: [{offset,length,style}], entityRanges: [{offset,length,key}] } ],
 *     entityMap: [ { key, type, data } ],        // type: LINK / MEDIA / TWEET / MARKDOWN / TWEMOJI など
 *     media:   { '<mediaId>': { kind: 'image' | 'video', url?: 元画像のURL, durationMillis?: 動画の長さ } }
 *   }
 *
 * offset / length は「Unicode のコードポイント単位」(UTF-16 の長さではない)。
 * 絵文字(サロゲートペア)を含む本文で位置がずれないよう、Array.from で文字に分けて扱う。
 *
 * 出力: { markdown, images: [{ url, path }], videoCount }
 *   images は ZIP に入れる画像(path は ZIP内のパス。マークダウンからの相対パスと同じ)。
 *   動画はZIPに入れない。動画の位置には連番付きの注記を入れる。
 */
(function (global) {
    'use strict';

    // 引用元ポストの始まり・終わりの行(テキスト保存と同じ表記)
    const QUOTE_START = '--- 引用元ポスト ---';
    const QUOTE_END = '--- 引用元ポスト ここまで ---';

    // ---- 文字の扱い ----

    function toChars(text) {
        return Array.from(typeof text === 'string' ? text : '');
    }

    // マークダウンの記号として解釈されてしまう文字を、バックスラッシュで打ち消す
    function escapeText(text) {
        return text
            .replace(/([\\`*[\]<~])/g, '\\$1')
            // 単語の途中のアンダースコアは安全。語の切れ目にあるものだけ打ち消す
            .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_');
    }

    // 行頭の「# 」「> 」「- 」「1. 」などが、見出し・引用・リストと解釈されるのを防ぐ
    function escapeLineStarts(text) {
        return text.replace(/^([ \t]*)(#|>|[-+] |\d+[.)] )/gm, '$1\\$2');
    }

    // 単独の改行(行内の改行)を、マークダウンの改行(行末に空白2つ)にする。空行(段落の区切り)はそのまま
    function hardBreaks(text) {
        return text.replace(/[ \t]+\n/g, '\n').replace(/([^\n])\n(?=[^\n])/g, '$1  \n');
    }

    // 前後の空白は記号の外に出す(「** 太字**」は太字にならないため)
    function wrapMarker(text, marker) {
        const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
        if (!m || m[2] === '') return text;
        return m[1] + marker + m[2] + marker + m[3];
    }

    function codeSpan(text) {
        const fence = /`/.test(text) ? '``' : '`';
        const pad = /^`|`$/.test(text) ? ' ' : '';
        return fence + pad + text + pad + fence;
    }

    function safeUrl(url) {
        return String(url).replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
    }

    // ---- 行内の整形(太字・斜体・取り消し線・リンク) ----

    function styleKind(style) {
        const s = String(style || '').toLowerCase();
        if (s === 'bold') return 'bold';
        if (s === 'italic') return 'italic';
        if (s === 'strikethrough') return 'strike';
        if (s === 'code') return 'code';
        return null;
    }

    function renderInline(block, entities, options) {
        const chars = toChars(block.text);
        const n = chars.length;
        if (n === 0) return '';

        const bold = new Array(n).fill(false);
        const italic = new Array(n).fill(false);
        const strike = new Array(n).fill(false);
        const code = new Array(n).fill(false);
        const link = new Array(n).fill(null);   // リンク先のURL(無ければ null)

        for (const r of (block.inlineStyleRanges || [])) {
            const kind = styleKind(r.style);
            if (!kind || (kind === 'bold' && options.noBold)) continue;
            const arr = kind === 'bold' ? bold : kind === 'italic' ? italic : kind === 'strike' ? strike : code;
            const end = Math.min(n, r.offset + r.length);
            for (let i = Math.max(0, r.offset); i < end; i++) arr[i] = true;
        }
        for (const r of (block.entityRanges || [])) {
            const entity = entities.get(String(r.key));
            if (!entity || entity.type !== 'LINK' || !entity.data || typeof entity.data.url !== 'string') continue;
            const end = Math.min(n, r.offset + r.length);
            for (let i = Math.max(0, r.offset); i < end; i++) link[i] = entity.data.url;
        }

        // 属性がすべて同じ連続部分(run)に分ける
        const runs = [];
        let start = 0;
        for (let i = 1; i <= n; i++) {
            if (i === n
                || bold[i] !== bold[start] || italic[i] !== italic[start]
                || strike[i] !== strike[start] || code[i] !== code[start]
                || link[i] !== link[start]) {
                runs.push({
                    text: chars.slice(start, i).join(''),
                    bold: bold[start], italic: italic[start], strike: strike[start], code: code[start],
                    link: link[start]
                });
                start = i;
            }
        }

        const renderRun = (run) => {
            if (run.code) return codeSpan(run.text);
            let s = escapeText(run.text);
            if (run.strike) s = wrapMarker(s, '~~');
            if (run.italic) s = wrapMarker(s, '*');
            if (run.bold) s = wrapMarker(s, '**');
            return s;
        };

        // 同じリンクが続く部分は、1つのリンクにまとめる
        let out = '';
        let i = 0;
        while (i < runs.length) {
            const run = runs[i];
            if (!run.link) {
                out += renderRun(run);
                i++;
                continue;
            }
            let j = i;
            let rawText = '';
            let inner = '';
            while (j < runs.length && runs[j].link === run.link) {
                rawText += runs[j].text;
                inner += renderRun(runs[j]);
                j++;
            }
            if (rawText.trim() === run.link && !runs.slice(i, j).some((r) => r.bold || r.italic || r.strike || r.code)) {
                out += '<' + run.link + '>';   // 表示文字がURLそのものなら、自動リンクの形にする
            } else {
                out += '[' + inner + '](' + safeUrl(run.link) + ')';
            }
            i = j;
        }
        return out;
    }

    // ---- ブロックごとの整形 ----

    // 引用(> )で囲む。paragraphs は「行の配列」の配列(段落ごと)。段落の中の行は改行でつなぐ
    function toBlockquote(paragraphs) {
        const lines = [];
        paragraphs.forEach((para, index) => {
            if (index > 0) lines.push('>');
            para.forEach((line, k) => {
                lines.push('> ' + line + (k < para.length - 1 ? '  ' : ''));
            });
        });
        return lines.join('\n');
    }

    function embeddedQuote(info, tweetId, labels) {
        const meta = [];
        const url = (info && info.url) || ('https://x.com/i/status/' + tweetId);
        meta.push(url);
        if (info && (info.displayName || info.username)) {
            meta.push(((info.displayName || '') + ' ' + (info.username || '')).trim());
        }
        if (info && info.timestampText) meta.push('Timestamp: ' + info.timestampText);

        const paragraphs = [[QUOTE_START], meta];
        if (info && info.text) {
            paragraphs.push(escapeText(info.text).split('\n').map((l) => l.replace(/^(\s*)(#|>|[-+] |\d+[.)] )/, '$1\\$2')));
        }
        paragraphs.push([QUOTE_END]);
        return toBlockquote(paragraphs.map((p, idx) => (idx === 1 ? p.map(escapeUrlLine) : p)));
    }

    function escapeUrlLine(line) {
        // URLの行はそのまま(アンダースコアなどを打ち消すと、URLが壊れて見えるため)
        return /^https?:\/\//.test(line) ? line : escapeText(line);
    }

    function formatDuration(ms) {
        if (typeof ms !== 'number' || !(ms > 0)) return '';
        const total = Math.round(ms / 1000);
        const m = Math.floor(total / 60);
        const s = total % 60;
        return m + ':' + String(s).padStart(2, '0');
    }

    function imagePathFor(url, name, images, imageByUrl) {
        const key = url;
        if (imageByUrl.has(key)) return imageByUrl.get(key);
        let ext = 'jpg';
        let download = url;
        try {
            const u = new URL(url);
            const m = /^\/media\/([A-Za-z0-9_-]+)\.([A-Za-z0-9]+)$/.exec(u.pathname);
            if (u.hostname === 'pbs.twimg.com' && m) {
                ext = m[2].toLowerCase();
                // 元の解像度で取る(x_img_dl と同じ指定)
                download = 'https://pbs.twimg.com/media/' + m[1] + '?format=' + ext + '&name=orig';
            } else {
                const fmt = u.searchParams.get('format');
                const dot = /\.([A-Za-z0-9]+)$/.exec(u.pathname);
                ext = (fmt || (dot && dot[1]) || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
                if (u.hostname === 'pbs.twimg.com' && u.pathname.indexOf('/media/') === 0) {
                    u.searchParams.set('name', 'orig');
                    download = u.href;
                }
            }
        } catch (e) {
            // URLとして読めなくても、そのまま取得を試みる
        }
        const path = 'media/' + name + '.' + ext;
        images.push({ url: download, path: path });
        imageByUrl.set(key, path);
        return path;
    }

    /**
     * 記事データをマークダウンにする。
     * options:
     *   labels:   { image(n), video(n, duration), videoNote, unsupported(type), cover, saveNote? } 表示文言(言語に合わせて呼び出し側が用意する)
     *   headerLines: タイトルの下に入れる行(URL・投稿者・投稿日時)
     *   introText: 記事のポスト自身の本文(あれば、ヘッダー行の次・カバー画像の前に、通常の段落として入れる)
     *   getEmbedded(tweetId): 記事に埋め込まれた引用ポストの内容 { url, displayName, username, timestampText, text } または null
     */
    function renderArticle(article, options) {
        options = options || {};
        const labels = options.labels || {};
        const entities = new Map();
        for (const e of (article.entityMap || [])) {
            if (e) entities.set(String(e.key), e);
        }
        const media = article.media || {};

        const images = [];
        const imageByUrl = new Map();
        let imageNo = 0;
        let videoNo = 0;

        const pieces = [];   // { text, list }  list: 同じ種類のリストが続くとき、空行を入れずにつなぐための目印
        let orderedNo = 0;
        let codeLines = null;

        const flushCode = () => {
            if (codeLines) {
                pieces.push({ text: '```\n' + codeLines.join('\n') + '\n```' });
                codeLines = null;
            }
        };

        for (const block of (article.blocks || [])) {
            const type = block.type || 'unstyled';
            if (type !== 'code-block') flushCode();
            if (type !== 'ordered-list-item') orderedNo = 0;

            if (type === 'atomic') {
                const range = (block.entityRanges || [])[0];
                const entity = range ? entities.get(String(range.key)) : null;
                const etype = entity ? entity.type : '';
                const data = (entity && entity.data) || {};

                if (etype === 'MEDIA') {
                    for (const item of (data.mediaItems || [])) {
                        const m = media[String(item.mediaId)];
                        if (m && m.kind === 'image' && m.url) {
                            imageNo++;
                            const path = imagePathFor(m.url, 'img-' + String(imageNo).padStart(2, '0'), images, imageByUrl);
                            pieces.push({ text: '![' + (labels.image ? labels.image(imageNo) : '') + '](' + path + ')' });
                        } else if (m && m.kind === 'video') {
                            videoNo++;
                            const text = labels.video ? labels.video(videoNo, formatDuration(m.durationMillis)) : ('動画 #' + videoNo);
                            pieces.push({ text: '> ' + text });
                        } else {
                            pieces.push({ text: '> ' + (labels.unsupported ? labels.unsupported('MEDIA') : '(MEDIA)') });
                        }
                    }
                } else if (etype === 'TWEET') {
                    const tweetId = String(data.tweetId || '');
                    const info = options.getEmbedded ? options.getEmbedded(tweetId) : null;
                    pieces.push({ text: embeddedQuote(info, tweetId, labels) });
                } else if (etype === 'MARKDOWN') {
                    // コードブロックや表。Xが持っているマークダウンをそのまま使う
                    if (typeof data.markdown === 'string' && data.markdown.trim() !== '') {
                        pieces.push({ text: data.markdown.replace(/\s+$/, '') });
                    }
                } else if (etype === 'DIVIDER') {
                    pieces.push({ text: '---' });
                } else if (etype) {
                    pieces.push({ text: '> ' + (labels.unsupported ? labels.unsupported(etype) : '(' + etype + ')') });
                }
                continue;
            }

            if (type === 'code-block') {
                if (!codeLines) codeLines = [];
                codeLines.push(block.text || '');
                continue;
            }

            const isHeader = /^header-/.test(type);
            let text = renderInline(block, entities, { noBold: isHeader });
            if (text.trim() === '') continue;   // 空の段落

            if (isHeader) {
                const level = { 'header-one': 1, 'header-two': 2, 'header-three': 3 }[type] || 3;
                pieces.push({ text: '#'.repeat(level) + ' ' + text.replace(/\s*\n\s*/g, ' ').trim() });
            } else if (type === 'ordered-list-item') {
                orderedNo++;
                pieces.push({ text: orderedNo + '. ' + hardBreaks(text).replace(/\n/g, '\n   '), list: 'ol' });
            } else if (type === 'unordered-list-item') {
                pieces.push({ text: '- ' + hardBreaks(text).replace(/\n/g, '\n  '), list: 'ul' });
            } else if (type === 'blockquote') {
                pieces.push({ text: hardBreaks(escapeLineStarts(text)).split('\n').map((l) => '> ' + l).join('\n') });
            } else {
                pieces.push({ text: hardBreaks(escapeLineStarts(text)) });
            }
        }
        flushCode();

        // 先頭: タイトル・カバー画像・投稿者などの情報
        const head = [];
        if (article.title) head.push('# ' + escapeText(article.title).replace(/\s*\n\s*/g, ' '));
        if (options.headerLines && options.headerLines.length > 0) {
            head.push(options.headerLines.map((l, i, arr) => (i < arr.length - 1 ? l + '  ' : l)).join('\n'));
        }
        if (typeof options.introText === 'string' && options.introText.trim() !== '') {
            head.push(hardBreaks(escapeLineStarts(escapeText(options.introText.trim()))));
        }
        if (article.cover && article.cover.url) {
            const path = imagePathFor(article.cover.url, 'cover', images, imageByUrl);
            head.push('![' + (labels.cover || '') + '](' + path + ')');
        }
        if (videoNo > 0 && labels.videoNote) {
            head.push('> ' + labels.videoNote);
        }

        const body = [];
        pieces.forEach((p, i) => {
            const prev = pieces[i - 1];
            const sep = i === 0 ? '' : (prev && p.list && prev.list === p.list ? '\n' : '\n\n');
            body.push(sep + p.text);
        });

        const markdown = head.concat(body.length > 0 ? [body.join('')] : []).join('\n\n').trim() + '\n';
        return { markdown: markdown, images: images, videoCount: videoNo };
    }

    global.XMD = {
        QUOTE_START,
        QUOTE_END,
        renderArticle
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = global.XMD;
})(typeof self !== 'undefined' ? self : this);
