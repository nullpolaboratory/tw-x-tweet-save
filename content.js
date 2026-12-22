const ICONS = {
    COPY: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="action-button-svg"><path fill-rule="evenodd" d="M11 8.5H18.5A2.5 2.5 0 0 1 21 11V18.5A2.5 2.5 0 0 1 18.5 21H11A2.5 2.5 0 0 1 8.5 18.5V11A2.5 2.5 0 0 1 11 8.5ZM11.5 10.5A1 1 0 0 0 10.5 11.5V18A1 1 0 0 0 11.5 19H18A1 1 0 0 0 19 18V11.5A1 1 0 0 0 18 10.5ZM3 5.5A2.5 2.5 0 0 1 5.5 3H15V5H5.5A.5 .5 0 0 0 5 5.5V15H3Z"/></svg>',
    SAVE: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="action-button-svg"><path fill-rule="evenodd" d="M5.5 3H16.5L21 7.5V18.5A2.5 2.5 0 0 1 18.5 21H5.5A2.5 2.5 0 0 1 3 18.5V5.5A2.5 2.5 0 0 1 5.5 3ZM8 5H14V8.5H8ZM7.5 19V14.5A2 2 0 0 1 9.5 12.5H14.5A2 2 0 0 1 16.5 14.5V19Z"/></svg>',
    LINK: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="action-button-svg"><path fill-rule="evenodd" d="M10.90 8.86L10.88 8.92L10.92 8.97L11.49 9.02L11.95 9.11L13.04 9.54L16.61 5.97L16.82 5.81L17.25 5.68L17.64 5.73L18.03 5.97L18.27 6.36L18.32 6.61L18.30 6.87L18.22 7.12L18.07 7.34L13.63 11.75L13.34 11.89L13.01 11.92L12.70 11.85L12.42 11.67L12.37 11.63L12.99 11.01L13.01 10.93L12.42 10.48L11.89 10.24L11.50 10.14L10.92 10.08L10.34 10.14L9.78 10.31L9.26 10.58L8.80 10.96L4.56 15.20L4.08 15.82L3.84 16.36L3.69 17.12L3.71 17.71L3.91 18.47L4.19 18.99L4.70 19.57L5.35 20.01L6.09 20.26L6.87 20.31L7.64 20.16L8.34 19.82L8.80 19.44L13.11 15.13L13.11 15.06L13.06 15.02L12.51 14.98L11.80 14.82L10.96 14.46L7.24 18.15L6.94 18.29L6.61 18.32L6.30 18.24L5.97 18.03L5.78 17.76L5.68 17.39L5.71 17.06L5.89 16.71L10.21 12.37L10.48 12.18L10.79 12.09L11.12 12.10L11.48 12.25L11.63 12.37L11.01 12.99L11.00 13.08L11.41 13.41L11.75 13.61L12.49 13.86L13.08 13.92L13.66 13.86L14.22 13.69L14.75 13.41L15.20 13.04L19.44 8.80L19.81 8.35L20.09 7.82L20.30 7.07L20.30 6.29L20.16 5.71L19.92 5.18L19.57 4.70L19.15 4.30L18.65 3.99L18.10 3.78L17.51 3.69L16.93 3.71L16.35 3.84L15.82 4.08L15.34 4.43Z"/></svg>'
};

// 引用元ポストの始まりを示す行(通常のポストの引用と、記事の本文に埋め込まれた引用で共通)
// 前後に空行を1行ずつ入れて、見やすくする
const QUOTE_HEADER = '--- 引用元ポスト ---';
// 引用元ポストの終わりを示す行(記事の本文の途中に埋め込まれた引用だけ。
// 記事では引用のあとにも本文が続くため、終わりも示す)
const QUOTE_FOOTER = '--- 引用元ポスト ここまで ---';
// 自動翻訳が表示されているとき、翻訳文のあとに原文を入れるための見出し
const ORIGINAL_HEADER = '--- 原文 ---';

// inject.js への問い合わせのタイムアウト(ms)。inject.js が動いていない場合に備えた保険
const LOOKUP_TIMEOUT_MS = 500;

// t.co の短縮URL(https://t.co/xxxx)の形式
const TCO_URL_RE = /^https:\/\/t\.co\/[A-Za-z0-9]+$/;

// ---- 表示言語(設定で切り替え。既定は日本語) ----
// ツールチップは作成時に data-xext-title へ辞書のキーを控え、言語が変わったら付け直す。
// (I18N.applyDom は <html> の属性を書き換えるので、Xのページ側では使わない)
I18N.extend({"ja": {"ext.tip.copy": "ツイートをコピー", "ext.tip.save": "ツイートを保存", "ext.tip.saved": "ツイートを保存済み(もう一度押すと再保存)", "ext.tip.savedShift": "ツイートを保存済み(Shift+クリックで済みを解除 / 押すと再保存)", "ext.tip.link": "リンクをコピー", "ext.msg.copied": "コピー済", "ext.msg.failed": "失敗", "ext.msg.partial": "一部失敗"}, "en": {"ext.tip.copy": "Copy Tweet", "ext.tip.save": "Save Tweet", "ext.tip.saved": "Tweet saved (click to save again)", "ext.tip.savedShift": "Tweet saved (Shift+click to unmark / click to save again)", "ext.tip.link": "Copy Link", "ext.msg.copied": "Copied!", "ext.msg.failed": "Failed!", "ext.msg.partial": "Partly failed"}});
function applyXextTooltips() {
    document.querySelectorAll('[data-xext-title]').forEach((el) => {
        el.title = I18N.t(el.dataset.xextTitle);
    });
}
I18N.load().then(applyXextTooltips);
I18N.watch();
I18N.onChange(applyXextTooltips);

// ボタンごとの「元のアイコン」と「メッセージを戻すタイマー」
const originalIcons = new WeakMap();
const messageTimers = new WeakMap();

function createIconButton(iconSvg, titleKey, onClick, order) {
    const buttonContainer = document.createElement('div');
    buttonContainer.className = 'action-button-container';
    buttonContainer.dataset.xextOrder = String(order); // 並び順(30=コピー, 31=保存, 32=リンク)
    buttonContainer.dataset.xextTitle = titleKey;   // 言語が変わったとき、付け直せるように控える
    buttonContainer.title = I18N.t(titleKey);

    const iconWrapper = document.createElement('div');
    iconWrapper.innerHTML = iconSvg;
    buttonContainer.appendChild(iconWrapper);
    originalIcons.set(buttonContainer, iconSvg);

    buttonContainer.addEventListener('click', onClick);

    return buttonContainer;
}

function showTemporaryMessage(button, message) {
    const iconWrapper = button.firstChild;
    iconWrapper.innerHTML = `<span class="status-message">${message}</span>`;

    // 2秒以内に再度押された場合は、前のタイマーを取り消して2秒数え直す。
    // 元のアイコンは「表示中の内容」ではなく、作成時に控えたものから戻す
    // (表示中の内容を控えると、連打でメッセージ表示が元アイコンとして残ってしまう)。
    clearTimeout(messageTimers.get(button));
    messageTimers.set(button, setTimeout(() => {
        iconWrapper.innerHTML = originalIcons.get(button);
    }, 2000));
}

// ---- ダウンロード履歴(「済み」マーク) ----
// 履歴はポストのIDで覚えている(history.js)。保存したポストは、保存ボタンの右下に「青い四角+白いチェック」のバッジが付く
// (画像・動画のボタンと同じ形)。コピーとリンクコピーのボタンは、クリップボードに入れるだけなので対象外。
// 履歴が変わったとき(保存した・別のタブで消した・オプションで件数を変えた、など)は、表示中のポストのマークを付け直す。
// 同じフレームに集中した変更は、次の描画の直前に1回だけ処理する。
let markRefreshScheduled = false;
function scheduleMarkRefresh() {
    if (markRefreshScheduled) return;
    markRefreshScheduled = true;
    requestAnimationFrame(() => {
        markRefreshScheduled = false;
        document.querySelectorAll(TWEET_SELECTOR).forEach(updateSaveMark);
    });
}
const historyState = XHIST.createClientState(scheduleMarkRefresh);

// 外側ポスト(引用ブロックを除く)のIDだけを軽く取り出す。extractTweetDetails と同じ判定で、保存時に履歴へ記録するIDと一致する。
function getPostTweetId(post) {
    // 新UI(data-testid が無い画面)は、xdom.js で取り出す
    if (XDOM.isNewPost(post)) {
        const info = XDOM.extractNewInfo(post);
        return info ? info.tweetId : null;
    }
    const userNames = post.querySelectorAll('[data-testid="User-Name"]');
    let quoteBlock = null;
    if (userNames.length >= 2) {
        const block = userNames[1].closest('div[role="link"]');
        if (block && post.contains(block) && !block.contains(userNames[0])) quoteBlock = block;
    }
    const anchors = Array.from(post.querySelectorAll('a[href*="/status/"]'))
        .filter(a => a.querySelector('time'))
        .filter(a => !(quoteBlock && quoteBlock.contains(a)));
    const mainAnchor = anchors.length > 0 ? anchors[anchors.length - 1] : null;
    if (!mainAnchor) return null;
    const pathParts = new URL(mainAnchor.href, location.href).pathname.replace(/\/photo\/\d+$/, '').split('/');
    const statusIndex = pathParts.indexOf('status');
    if (statusIndex > 1 && pathParts[statusIndex + 1]) return pathParts[statusIndex + 1];
    return null;
}

// 保存ボタンの「済み」のアイコン。フロッピーを少し小さくして左上に寄せ、右下にバッジを付ける。
// SVG の mask は id で参照されるため、ポストごとに同じ id が並ばないよう連番で一意にする。
let saveMaskSequence = 0;
function buildSaveDoneIcon() {
    const maskId = `xext-save-mask-${++saveMaskSequence}`;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="action-button-svg">' +
        `<defs><mask id="${maskId}"><rect width="24" height="24" fill="white"></rect><rect x="10.5" y="10.5" width="14" height="14" rx="3.5" fill="black"></rect></mask></defs>` +
        `<g mask="url(#${maskId})"><path transform="translate(0.4 0.4) scale(0.83)" fill-rule="evenodd" d="M5.5 3H16.5L21 7.5V18.5A2.5 2.5 0 0 1 18.5 21H5.5A2.5 2.5 0 0 1 3 18.5V5.5A2.5 2.5 0 0 1 5.5 3ZM8 5H14V8.5H8ZM7.5 19V14.5A2 2 0 0 1 9.5 12.5H14.5A2 2 0 0 1 16.5 14.5V19Z"/></g>` +
        '<rect x="12" y="12" width="11" height="11" rx="2.5" fill="#1d9bf0"></rect>' +
        '<path d="M14.6 17.7l2.1 2.1 3.7-3.9" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"></path>' +
        '</svg>';
}

// 保存ボタンの「済み」の表示(アイコンとツールチップ)を、状態に合わせる。変わっていなければ何もしない。
function setSaveButtonDone(button, done) {
    const flag = done ? '1' : '0';
    if (button.dataset.xextDone !== flag) {
        button.dataset.xextDone = flag;
        const svg = done ? buildSaveDoneIcon() : ICONS.SAVE;
        originalIcons.set(button, svg);   // メッセージ表示のあとに戻すアイコンも、新しいほうにする
        const iconWrapper = button.firstChild;
        // 「失敗」などのメッセージを表示中は、アイコンに触らない(メッセージが消えるときに、新しいアイコンに戻る)
        if (!iconWrapper.querySelector('.status-message')) iconWrapper.innerHTML = svg;
    }
    const titleKey = done
        ? (historyState.isShiftEnabled() ? 'ext.tip.savedShift' : 'ext.tip.saved')
        : 'ext.tip.save';
    if (button.dataset.xextTitle !== titleKey) {
        button.dataset.xextTitle = titleKey;
        button.title = I18N.t(titleKey);
    }
}

// このポストの保存ボタンの「済み」の表示を、履歴に合わせて更新する
function updateSaveMark(post) {
    const button = post.querySelector('.action-button-container[data-xext-order="31"]');
    if (!button) return;
    let done = false;
    if (historyState.isEnabled()) {
        const id = getPostTweetId(post);
        done = !!id && historyState.isMarked(id);
    }
    setSaveButtonDone(button, done);
}

// ---- ボタン並び順の統一 (3つの拡張機能で同一の処理を共有) ----
// 順序: 画像DL(10) → 動画DL(20) → コピー(30) → 保存(31) → リンクコピー(32)
// どの拡張機能が先に読み込まれても、挿入のたびに順序番号どおりへ並べ直すため結果は同じになる。
function sortXExtButtons(actionsBar) {
    const children = Array.from(actionsBar.children);
    const extButtons = children.filter(el => el.dataset && el.dataset.xextOrder);
    if (extButtons.length === 0) {
        return;
    }
    // 拡張機能のボタンではない最後の要素(=共有ボタン)の直前に並べる
    const anchor = children.slice().reverse().find(el => !(el.dataset && el.dataset.xextOrder)) || null;
    const sorted = extButtons.slice().sort((a, b) => Number(a.dataset.xextOrder) - Number(b.dataset.xextOrder));

    // すでに「順序どおり かつ 共有ボタンの直前に連続」なら何もしない(不要なDOM操作を避ける)
    const startIndex = anchor ? children.indexOf(anchor) - sorted.length : children.length - sorted.length;
    const alreadySorted = sorted.every((el, i) => children[startIndex + i] === el);
    if (alreadySorted) {
        return;
    }
    sorted.forEach(el => actionsBar.insertBefore(el, anchor));
}

function injectButtons(post) {
    if (XDOM.isNewPost(post) && XDOM.isNestedPost(post)) return; // 新UI: 他の投稿や引用・埋め込みの枠の中の投稿には付けない(旧UIは従来どおり)
    // すでにボタンが付いていれば何もしない。Xの再描画でボタンが消えていれば、付け直す
    if (post.querySelector('.action-button-container')) {
        // ボタンがあっても、Xが要素を使い回して中身が別の投稿に変わっていることがあるので、「済み」の表示は確かめ直す
        updateSaveMark(post);
        return;
    }

    const actionsBar = XDOM.findActionBar(post);
    if (!actionsBar) return;

    let copyButton, saveButton, linkButton;

    const copyHandler = async (e) => {
        e.stopPropagation();
        e.preventDefault();
        try {
            const tweetDetails = await getTweetDetails(post);
            await navigator.clipboard.writeText(tweetDetails.textContent);
            showTemporaryMessage(copyButton, I18N.t('ext.msg.copied'));
        } catch (err) {
            showTemporaryMessage(copyButton, I18N.t('ext.msg.failed'));
            console.error('Failed to copy: ', err);
        }
    };

    const linkHandler = async (e) => {
        e.stopPropagation();
        e.preventDefault();
        try {
            // 通信問い合わせ(引用元URLなど)は不要なので、DOMから取得するだけの同期処理を使う
            const postUrl = extractTweetDetails(post, null).postUrl;
            if (!postUrl) throw new Error('Post URL not found');
            await navigator.clipboard.writeText(postUrl);
            showTemporaryMessage(linkButton, I18N.t('ext.msg.copied'));
        } catch (err) {
            showTemporaryMessage(linkButton, I18N.t('ext.msg.failed'));
            console.error('Failed to copy link: ', err);
        }
    };

    const saveHandler = async (e) => {
        e.stopPropagation();
        e.preventDefault();
        // Shift+クリック: 保存はせず、このポストの「済み」を付け外しする(オプションでオフにできる)
        if (e.shiftKey && historyState.isShiftEnabled()) {
            const id = getPostTweetId(post);
            if (id) XHIST.request('toggle', { id }).catch((err) => console.warn('Failed to update the history:', err));
            return;
        }
        let tweetDetails;
        try {
            tweetDetails = await getTweetDetails(post);
        } catch (err) {
            showTemporaryMessage(saveButton, I18N.t('ext.msg.failed'));
            console.error('Failed to save: ', err);
            return;
        }
        // 記事で、マークダウン保存がONなら、マークダウン+画像のZIPで保存する。
        // マークダウンを作れなかったときだけ、これまでどおりテキストで保存する。
        if (await shouldSaveMarkdown(post)) {
            let markdownResult = null;
            try {
                markdownResult = await buildArticleMarkdown(post, tweetDetails);
            } catch (err) {
                console.error('Failed to build Markdown, saving as text instead: ', err);
            }
            if (markdownResult) {
                chrome.runtime.sendMessage({
                    action: "saveMarkdownZip",
                    tweetInfo: tweetDetails.tweetInfo,
                    markdown: markdownResult.markdown,
                    images: markdownResult.images
                }, (response) => {
                    if (response && response.status === 'success') {
                        // 一部の画像だけ取れなかったときは、知らせる(取れなかったURLはZIP内の media/_failed.txt にある)
                        if (response.failedImages > 0) showTemporaryMessage(saveButton, I18N.t('ext.msg.partial'));
                    } else {
                        showTemporaryMessage(saveButton, I18N.t('ext.msg.failed'));
                        console.error('Failed to save Markdown: ', response ? response.error : 'Unknown error');
                    }
                });
                return;
            }
        }

        chrome.runtime.sendMessage({ action: "saveText", tweetInfo: tweetDetails.tweetInfo, textContent: tweetDetails.textContent }, (response) => {
            if (response && response.status === 'success') {
                // 保存成功時は何も表示しない(失敗時のみ 'Failed!' を表示)
            } else {
                showTemporaryMessage(saveButton, I18N.t('ext.msg.failed'));
                console.error('Failed to save: ', response ? response.error : 'Unknown error');
            }
        });
    };

    copyButton = createIconButton(ICONS.COPY, 'ext.tip.copy', copyHandler, 30);
    saveButton = createIconButton(ICONS.SAVE, 'ext.tip.save', saveHandler, 31);
    saveButton.dataset.xextDone = '0';
    linkButton = createIconButton(ICONS.LINK, 'ext.tip.link', linkHandler, 32);
    if (XDOM.isNewPost(post)) {
        // 新UIのバーは幅が詰まると縮むので、ボタンは縮めない。
        // また、新UIは全要素を box-sizing: border-box にしているため、アイコン(24px+余白4px)が16pxに縮んで見える。
        // 新UIのボタンにだけ目印のクラスを付け、styles.css で content-box に戻す(旧UIの見た目は変えない)
        [copyButton, saveButton, linkButton].forEach((button) => {
            button.style.flexShrink = '0';
            button.classList.add('xext-new-ui');
        });
    }

    // Insert before the last icon (share button)
    const lastIcon = actionsBar.lastElementChild;
    if (lastIcon) {
        actionsBar.insertBefore(copyButton, lastIcon);
        actionsBar.insertBefore(saveButton, lastIcon);
        actionsBar.insertBefore(linkButton, lastIcon);
    } else {
        actionsBar.appendChild(copyButton);
        actionsBar.appendChild(saveButton);
        actionsBar.appendChild(linkButton);
    }
    sortXExtButtons(actionsBar);
    updateSaveMark(post);
}

// ---- ツイートの監視と(再)注入 ----
// Xはタイムラインを仮想化し、記事(article)やアクションバーを作り直すことがある。
// 「article が追加されたとき」だけでなく「article の中身が追加されたとき」も対象にし、
// ボタンが無ければ付け直す(injectButtons はボタンの有無を確認するので、何度呼んでも安全)。
// 同じフレームに集中した変更は Set でまとめ、次の描画の直前に1回だけ処理する。
// 監視対象は document.body 全体。primaryColumn は画面遷移で作り直されることがあり、
// 古い要素を監視し続けるとボタンが付かなくなるため。
// 投稿の目印は、旧UIと新UIの両方(xdom.js)
const TWEET_SELECTOR = XDOM.POST_SELECTOR;
const pendingTweets = new Set();
let flushScheduled = false;

function flushPendingTweets() {
    flushScheduled = false;
    const tweets = Array.from(pendingTweets);
    pendingTweets.clear();
    tweets.forEach(tweet => {
        if (tweet.isConnected) {
            injectButtons(tweet);
        }
    });
}

function queueTweet(tweet) {
    pendingTweets.add(tweet);
    if (!flushScheduled) {
        flushScheduled = true;
        requestAnimationFrame(flushPendingTweets);
    }
}

function queueTweetsIn(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) {
        return;
    }
    const owner = node.closest(TWEET_SELECTOR); // node 自身、または node を含む article
    if (owner) {
        queueTweet(owner);
    }
    node.querySelectorAll(TWEET_SELECTOR).forEach(queueTweet);
}

// 新UIは、読み込み中の枠(スケルトン)を先に出し、あとから投稿の中身に差し替える。
// 枠の段階では data-href などが付いていないことがあるので、それらの属性が付いたとき・変わったときも対象にする。
const tweetObserver = new MutationObserver(mutations => {
    for (const mutation of mutations) {
        if (mutation.type === 'attributes') {
            queueTweetsIn(mutation.target);
            continue;
        }
        mutation.addedNodes.forEach(queueTweetsIn);
    }
});
tweetObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: XDOM.OBSERVED_ATTRIBUTES
});

// すでに表示されているツイートには、すぐ注入する
document.querySelectorAll(TWEET_SELECTOR).forEach(tweet => injectButtons(tweet));

function parseArticleNode(node) {
    // 1. Visibility Check: Skip non-visible elements
    if (node.nodeType === Node.ELEMENT_NODE) {
        const computedStyle = window.getComputedStyle(node);
        if (computedStyle.display === 'none' || computedStyle.visibility === 'hidden' || node.offsetParent === null) {
            return '';
        }
    }

    // 2. Node Type Switch
    if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
        return '';
    }

    // 記事の本文に埋め込まれた引用元ポストは、中身をそのまま文字にせず、
    // 投稿者・日時・本文だけを「引用元」として整えて出力する(いいね数などは入れない)
    if (node.getAttribute('data-testid') === 'simpleTweet') {
        return formatEmbeddedPost(node);
    }

    let content = '';
    const tagName = node.tagName.toUpperCase();

    // Special handling for links
    if (tagName === 'A') {
        const href = node.getAttribute('href');
        let displayText = '';
        node.childNodes.forEach(child => {
            displayText += parseArticleNode(child);
        });
        // Ensure URL is absolute
        const absoluteUrl = href ? new URL(href, location.href).href : '';
        return `${displayText}[${absoluteUrl}]`;
    }
    
    // Process children for all other elements
    node.childNodes.forEach(child => {
        content += parseArticleNode(child);
    });

    // Add newlines based on block-level tags
    switch (tagName) {
        case 'P':
        case 'H1':
        case 'H2':
        case 'H3':
        case 'H4':
        case 'H5':
        case 'H6':
        case 'BLOCKQUOTE':
            return content + '\n\n';
        case 'DIV':
        case 'LI':
        case 'UL':
        case 'OL':
            return content + '\n';
        case 'BR':
            return '\n';
        default:
            return content;
    }
}


/**
 * 記事の本文に埋め込まれた引用元ポスト(data-testid="simpleTweet")を、
 * 「--- 引用元ポスト ---」 ... 「--- 引用元ポスト ここまで ---」の形のテキストにする。
 *
 * 取り出すのは、引用元のURL・投稿者・投稿日時・本文だけ。
 * 返信/リポスト/いいね/表示数、動画の長さ、「·」、「さらに表示」などは含めない。
 * (本文は tweetText の中だけを読むので、その外にある「さらに表示」は入らない。
 *  「さらに表示」で省略されている本文は、画面に表示されている部分までしか取れない。)
 * 引用元のURLは、日時のリンク(href)から得る。通信の内容を読む必要は無い。
 * 投稿者などが取れない場合は、取れた項目だけを出力する。
 */
function formatEmbeddedPost(embed) {
    const info = readEmbeddedPost(embed);

    const lines = [QUOTE_HEADER, ''];
    if (info.url) lines.push(info.url);
    const nameLine = `${info.displayName} ${info.username}`.trim();
    if (nameLine) lines.push(nameLine);
    if (info.timestamp !== null) lines.push(`Timestamp: ${XFN.formatDeviceAndUtc(info.timestamp)}`);
    if (info.text) lines.push('\n' + info.text);
    lines.push('', QUOTE_FOOTER);

    // 始まり・終わりの行の前後に空行を入れて、記事の本文と区別しやすくする
    return '\n\n' + lines.join('\n') + '\n\n';
}

/**
 * 記事の本文に埋め込まれた引用元ポスト(data-testid="simpleTweet")から、
 * 引用元のURL・投稿ID・投稿者・投稿日時・本文を取り出す(テキスト保存とマークダウン保存で共通)。
 * 取れなかった項目は、空文字(timestamp だけ null)にする。
 */
function readEmbeddedPost(embed) {
    const post = embed.querySelector('article[data-testid="tweet"]') || embed;

    // 引用元のURLと投稿日時: 日時(<time>)を含む /status/ のリンク
    let url = '';
    let timestamp = null;
    for (const a of post.querySelectorAll('a[href*="/status/"]')) {
        const timeElement = a.querySelector('time');
        if (!timeElement) continue;
        url = new URL(a.getAttribute('href'), location.href).href.replace(/\/photo\/\d+$/, '');
        const t = new Date(timeElement.getAttribute('datetime')).getTime();
        if (!isNaN(t)) timestamp = t;
        break;
    }

    // 投稿者(表示名と@ユーザー名)
    let displayName = '';
    let username = '';
    const userElement = post.querySelector('[data-testid="User-Name"]');
    if (userElement) {
        const nameElement = userElement.querySelector('div[dir="ltr"]');
        if (nameElement) displayName = getCombinedTextWithEmojis(nameElement).trim();
        for (const el of userElement.querySelectorAll('span, div')) {
            if (nameElement && nameElement.contains(el)) continue;
            const text = el.textContent.trim();
            if (/^@\w+$/.test(text)) {
                username = text;
                break;
            }
        }
    }
    // @ユーザー名が画面から取れなければ、URLから求める
    const urlMatch = /^https?:\/\/[^/]+\/([^/]+)\/status\/(\d+)/.exec(url);
    if (!username && urlMatch) username = '@' + urlMatch[1];
    // 投稿日時が画面から取れなければ、URLの投稿ID(Snowflake ID)から求める
    if (timestamp === null && urlMatch) timestamp = XFN.timestampFromTweetId(urlMatch[2]);

    // 本文(tweetText の中だけ。<span> で描画されたURLは、完全なURLに復元する)
    const textElement = post.querySelector('[data-testid="tweetText"]');
    const text = textElement ? getCombinedTextWithEmojis(textElement, null, true).trim() : '';

    const tweetId = urlMatch ? urlMatch[2] : '';
    return { url: url, tweetId: tweetId, displayName: displayName, username: username, timestamp: timestamp, text: text };
}

function extractArticleBodyText(post) {
    const articleBody = post.querySelector('[data-testid="twitterArticleRichTextView"]');
    if (!articleBody) return '';

    let text = parseArticleNode(articleBody);

    // Final cleanup: normalize newlines
    text = text.replace(/\n{3,}/g, '\n\n').trim();

    return text;
}


// ---------------------------------------------------------------------------
// マークダウン保存(記事)
// ---------------------------------------------------------------------------
// 設定(saveMarkdown)がONのとき、記事のページで保存ボタンを押すと、
// マークダウン(.md)と画像を1つのZIPにして保存する。通常のポストは、これまでどおりテキストで保存する。
//
// 本文の作り方は2通り。
//   1. 通信データから作る(主)。Xが記事を構造のまま(見出し・太字・リンク・コード・画像や動画の位置)
//      持っているので、画面から作るより正確。inject.js が、Xの通信を横から読んで控えている。
//   2. 画面(DOM)から作る(通信データが取れなかったときの代わり)。
// どちらも同じ形の「記事データ」にそろえ、markdown.js でマークダウンにする。

// マークダウンに入れる文言(表示言語に合わせる)
function markdownLabels() {
    return {
        image: (n) => I18N.t('md.image', { n: n }),
        video: (n, duration) => I18N.t('md.video', { n: n, duration: duration ? `(${duration})` : '' }),
        videoNote: I18N.t('md.videoNote'),
        unsupported: (type) => I18N.t('md.unsupported', { type: type }),
        cover: I18N.t('md.cover')
    };
}


// ---------------------------------------------------------------------------
// 新UIの記事
//
// 新UIの記事の画面(DOM)は、画面に見えている部分しか描画されない(離れた部分は消える)ので、
// 画面から本文を読むと途中が抜ける。そのため、新UIでは記事のデータ(inject.js が通信から控えたもの)だけから作る。
// データが取れなかったときは、記事としては扱わず、通常のポストとして保存する。
// ---------------------------------------------------------------------------

/** 新UI: 記事の本文(data-article-part="body")がある記事のページか。 */
function isNewUiArticle(post) {
    return Array.from(post.querySelectorAll('[data-article-part="body"]'))
        .some((el) => !XDOM.isInsideEmbed(post, el));
}

/** inject.js から受け取った「ポスト自身の本文」と「埋め込みポストの情報」を、安全な形にする(違えば空にする)。 */
function sanitizeArticleExtras(extras) {
    const result = { postText: '', embedded: {} };
    if (!extras || typeof extras !== 'object') return result;
    if (typeof extras.postText === 'string') result.postText = extras.postText;
    if (extras.embedded && typeof extras.embedded === 'object') {
        for (const id of Object.keys(extras.embedded)) {
            const e = extras.embedded[id];
            if (/^\d+$/.test(id) && e && typeof e.url === 'string' && typeof e.displayName === 'string'
                && typeof e.username === 'string' && typeof e.text === 'string') {
                result.embedded[id] = { url: e.url, displayName: e.displayName, username: e.username, text: e.text };
            }
        }
    }
    return result;
}

/**
 * 新UI: 記事に埋め込まれたポストを、投稿IDから引けるようにまとめる。
 * 通信のデータ(記事全体の分)を優先し、無いものだけ画面に出ている枠から補う。
 * 返す値は markdown.js の getEmbedded と同じ { url, displayName, username, timestampText, text }。
 */
function collectNewUiEmbeddedPosts(post, extras) {
    const map = new Map();
    const withTime = (tweetId, info) => {
        const t = XFN.timestampFromTweetId(tweetId);
        return {
            url: info.url,
            displayName: info.displayName,
            username: info.username,
            timestampText: t !== null ? XFN.formatDeviceAndUtc(t) : '',
            text: info.text,
            translated: !!info.translated
        };
    };
    for (const block of post.querySelectorAll(NEW_UI_QUOTE_SELECTOR)) {
        const info = readNewUiEmbeddedFrame(block, null);
        if (info && !map.has(info.id)) {
            map.set(info.id, withTime(info.id, info));
        }
    }
    for (const id of Object.keys(extras.embedded)) {
        const domInfo = map.get(id);
        const info = Object.assign({}, extras.embedded[id]);
        // 画面で自動翻訳が表示されている場合は、画面の翻訳文と通信データの原文を両方入れる
        if (domInfo && domInfo.translated) {
            info.text = formatTranslatedBody(domInfo.text, { translated: '', original: info.text });
        }
        map.set(id, withTime(id, info));
    }
    return map;
}

/** 新UI: 記事のデータを、テキスト保存用の文字列にする(旧UIの画面から作る文字列に合わせた形)。 */
function articleToPlainText(article, embedded) {
    const entities = new Map();
    for (const e of (article.entityMap || [])) {
        if (e) entities.set(String(e.key), e);
    }

    // リンクの文字の直後に [URL] を付ける(旧UIの出力と同じ)
    const withLinks = (block) => {
        const chars = Array.from(block.text || '');
        const urlAfter = new Map(); // 文字の位置 -> その直後に入れるURL
        for (const range of (block.entityRanges || [])) {
            const entity = entities.get(String(range.key));
            if (entity && entity.type === 'LINK' && entity.data && typeof entity.data.url === 'string') {
                urlAfter.set(Math.min(chars.length, range.offset + range.length), entity.data.url);
            }
        }
        let out = '';
        for (let i = 0; i <= chars.length; i++) {
            if (urlAfter.has(i)) out += `[${urlAfter.get(i)}]`;
            if (i < chars.length) out += chars[i];
        }
        return out;
    };

    const pieces = []; // { text, list }  list: 同じ種類のリストが続くときは、空行を入れない
    let orderedNo = 0;
    let codeLines = null;
    const flushCode = () => {
        if (codeLines) {
            pieces.push({ text: codeLines.join('\n') });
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
            const data = (entity && entity.data) || {};
            if (!entity) continue;
            if (entity.type === 'TWEET') {
                const id = String(data.tweetId || '');
                const info = embedded.get(id) || { url: `https://x.com/i/status/${id}`, displayName: '', username: '', timestampText: '', text: '' };
                const lines = [QUOTE_HEADER, ''];
                if (info.url) lines.push(info.url);
                const nameLine = `${info.displayName} ${info.username}`.trim();
                if (nameLine) lines.push(nameLine);
                if (info.timestampText) lines.push(`Timestamp: ${info.timestampText}`);
                if (info.text) lines.push('\n' + info.text);
                lines.push('', QUOTE_FOOTER);
                pieces.push({ text: lines.join('\n') });
            } else if (entity.type === 'MARKDOWN' && typeof data.markdown === 'string' && data.markdown.trim() !== '') {
                // コードブロックや表。コードの囲み(```)は外して、中身だけにする
                pieces.push({ text: data.markdown.replace(/^```[^\n]*\n/, '').replace(/\n```\s*$/, '').replace(/\s+$/, '') });
            } else if (entity.type === 'DIVIDER') {
                pieces.push({ text: '---' });
            }
            continue; // 画像・動画(MEDIA)は文字にならない
        }
        if (type === 'code-block') {
            if (!codeLines) codeLines = [];
            codeLines.push(block.text || '');
            continue;
        }

        const text = withLinks(block);
        if (text.trim() === '') continue;
        if (type === 'ordered-list-item') {
            orderedNo++;
            pieces.push({ text: `${orderedNo}. ${text}`, list: 'ol' });
        } else if (type === 'unordered-list-item') {
            pieces.push({ text: `- ${text}`, list: 'ul' });
        } else if (type === 'blockquote') {
            pieces.push({ text: text.split('\n').map((l) => '> ' + l).join('\n') });
        } else {
            pieces.push({ text: text });
        }
    }
    flushCode();

    let out = '';
    pieces.forEach((p, i) => {
        const prev = pieces[i - 1];
        out += (i === 0 ? '' : (prev && p.list && prev.list === p.list ? '\n' : '\n\n')) + p.text;
    });
    return out.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * 新UI: 記事のポストの、テキスト保存・コピー用の情報を作る。
 * 記事のデータが取れなかったときは null(呼び出し側は、通常のポストとして扱う)。
 */
async function getNewUiArticleDetails(post, details) {
    const tweetInfo = Object.assign({}, details.tweetInfo);
    const lookup = await requestLookup(tweetInfo.tweetId, { wantArticle: true });
    if (!lookup.article) return null;
    const extras = lookup.articleExtras;

    const parts = [];
    if (details.postUrl) parts.push(details.postUrl);
    parts.push(`${tweetInfo.displayName} ${tweetInfo.username}`);
    parts.push(`Timestamp: ${XFN.formatDeviceAndUtc(tweetInfo.timestamp)}`);
    // 記事のポスト自身の本文(記事へのリンクは除いてある)。あれば、題名の前に入れる
    if (extras.postText) parts.push('\n' + extras.postText);

    tweetInfo.title = lookup.article.title || '';
    if (tweetInfo.title) parts.push('\nTitle: ' + tweetInfo.title + '\n');
    parts.push('\n' + articleToPlainText(lookup.article, collectNewUiEmbeddedPosts(post, extras)));

    return Object.assign({}, details, { tweetInfo: tweetInfo, textContent: parts.join('\n') });
}

/** 新UI: 記事のマークダウンを作る。データが取れなければ、例外を投げる(呼び出し側がテキスト保存に切り替える)。 */
async function buildNewUiArticleMarkdown(post, details) {
    const tweetInfo = details.tweetInfo;
    const lookup = await requestLookup(tweetInfo.tweetId, { wantArticle: true });
    if (!lookup.article) throw new Error('The article data was not captured');
    const article = lookup.article;
    if (!article.title) article.title = tweetInfo.title || '';
    const extras = lookup.articleExtras;
    const embedded = collectNewUiEmbeddedPosts(post, extras);

    const headerLines = [];
    if (details.postUrl) headerLines.push(details.postUrl);
    headerLines.push(`${tweetInfo.displayName} ${tweetInfo.username}`);
    headerLines.push(`Timestamp: ${XFN.formatDeviceAndUtc(tweetInfo.timestamp)}`);

    const result = XMD.renderArticle(article, {
        labels: markdownLabels(),
        headerLines: headerLines,
        introText: extras.postText,
        getEmbedded: (tweetId) => embedded.get(String(tweetId)) || null
    });
    return { markdown: result.markdown, images: result.images, source: 'api' };
}

/** 記事に埋め込まれた引用元ポストを、投稿IDから引けるようにまとめる(画面に出ているものだけ)。 */
function collectEmbeddedPosts(post) {
    const map = new Map();
    for (const embed of post.querySelectorAll('[data-testid="simpleTweet"]')) {
        const info = readEmbeddedPost(embed);
        if (!info.tweetId) continue;
        map.set(info.tweetId, {
            url: info.url,
            displayName: info.displayName,
            username: info.username,
            timestampText: info.timestamp !== null ? XFN.formatDeviceAndUtc(info.timestamp) : '',
            text: info.text
        });
    }
    return map;
}

/** Draft.js のブロックのクラス名(longform-header-one など)から、ブロックの種類を得る。 */
function draftBlockType(element) {
    const m = /(?:^|\s)longform-([a-z-]+)/.exec(element.getAttribute('class') || '');
    return m ? m[1] : 'unstyled';
}

/**
 * 文章のブロックから、本文(text)と、太字・リンクの範囲(コードポイント単位)を読み取る。
 * 返り値: { text, inlineStyleRanges, links: [{ offset, length, url }] }
 */
function readDraftInline(blockElement) {
    const segments = [];   // { text, bold, link }
    const walk = (node, bold, link) => {
        if (node.nodeType === Node.TEXT_NODE) {
            if (node.textContent) segments.push({ text: node.textContent, bold: bold, link: link });
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const tag = node.tagName.toUpperCase();
        if (tag === 'IMG') {   // 絵文字の画像は、代わりのテキスト(alt)を文字にする
            const alt = node.getAttribute('alt');
            if (alt) segments.push({ text: alt, bold: bold, link: link });
            return;
        }
        if (tag === 'BR') {
            segments.push({ text: '\n', bold: bold, link: link });
            return;
        }
        if (tag === 'BUTTON' || tag === 'SVG') return;
        const weight = node.style ? node.style.fontWeight : '';
        const isBold = bold || weight === 'bold' || Number(weight) >= 600;
        let currentLink = link;
        if (tag === 'A' && node.getAttribute('href')) {
            currentLink = new URL(node.getAttribute('href'), location.href).href;
        }
        node.childNodes.forEach((child) => walk(child, isBold, currentLink));
    };
    blockElement.childNodes.forEach((child) => walk(child, false, null));

    let text = '';
    let position = 0;   // コードポイントでの位置
    const inlineStyleRanges = [];
    const links = [];
    for (const seg of segments) {
        const length = Array.from(seg.text).length;
        if (seg.bold) {
            const last = inlineStyleRanges[inlineStyleRanges.length - 1];
            if (last && last.offset + last.length === position) last.length += length;
            else inlineStyleRanges.push({ offset: position, length: length, style: 'Bold' });
        }
        if (seg.link) {
            const last = links[links.length - 1];
            if (last && last.url === seg.link && last.offset + last.length === position) last.length += length;
            else links.push({ offset: position, length: length, url: seg.link });
        }
        text += seg.text;
        position += length;
    }
    return { text: text, inlineStyleRanges: inlineStyleRanges, links: links };
}

/** 画面の表(<table>)を、GitHub形式のマークダウンの表にする。 */
function tableToMarkdown(table) {
    const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.querySelectorAll('th, td')).map((cell) => cell.textContent.trim().replace(/\|/g, '\\|').replace(/\n/g, ' ')));
    if (rows.length === 0) return '';
    const width = Math.max(...rows.map((r) => r.length));
    const pad = (r) => r.concat(new Array(width - r.length).fill(''));
    const lines = [`| ${pad(rows[0]).join(' | ')} |`, `| ${new Array(width).fill('---').join(' | ')} |`];
    rows.slice(1).forEach((r) => lines.push(`| ${pad(r).join(' | ')} |`));
    return lines.join('\n');
}

/**
 * 画面(DOM)から記事データを作る。通信データが取れなかったときの代わり。
 * 通信データより情報が少ない(コードブロックの言語、リストの入れ子、動画の長さなどは分からない)。
 */
function articleFromDom(post, title) {
    const body = post.querySelector('[data-testid="twitterArticleRichTextView"]');
    const blocks = [];
    const entityMap = [];
    const media = {};
    let entityKey = 0;
    let mediaKey = 0;
    const addEntity = (type, data) => {
        const key = String(entityKey++);
        entityMap.push({ key: key, type: type, data: data });
        return key;
    };
    const addAtomic = (type, data) => {
        const key = addEntity(type, data);
        blocks.push({ type: 'atomic', text: ' ', inlineStyleRanges: [], entityRanges: [{ offset: 0, length: 1, key: key }] });
    };

    if (body) {
        for (const element of body.querySelectorAll('[data-block="true"]')) {
            if (element.tagName.toUpperCase() !== 'SECTION') {
                // 文章のブロック(段落・見出し・リストなど)
                const inline = readDraftInline(element);
                const entityRanges = inline.links.map((l) => ({
                    offset: l.offset,
                    length: l.length,
                    key: addEntity('LINK', { url: l.url })
                }));
                blocks.push({ type: draftBlockType(element), text: inline.text, inlineStyleRanges: inline.inlineStyleRanges, entityRanges: entityRanges });
                continue;
            }

            // 埋め込み(引用ポスト・コードブロック・表・画像・動画)
            const embed = element.querySelector('[data-testid="simpleTweet"]');
            if (embed) {
                const info = readEmbeddedPost(embed);
                if (info.tweetId) addAtomic('TWEET', { tweetId: info.tweetId });
                continue;
            }
            const codeBlock = element.querySelector('[data-testid="markdown-code-block"]');
            if (codeBlock) {
                const codeElement = codeBlock.querySelector('pre') || codeBlock.querySelector('code');
                if (codeElement) addAtomic('MARKDOWN', { markdown: '```\n' + codeElement.textContent.replace(/\n$/, '') + '\n```' });
                continue;
            }
            const table = element.querySelector('table');
            if (table) {
                const md = tableToMarkdown(table);
                if (md) addAtomic('MARKDOWN', { markdown: md });
                continue;
            }
            const isVideo = element.querySelector('video, [data-testid="playButton"], img[src*="video_thumb"]');
            const photo = element.querySelector('[data-testid="tweetPhoto"] img, img[src*="pbs.twimg.com/media/"]');
            if (isVideo || photo) {
                const id = 'dom-' + (mediaKey++);
                if (isVideo) media[id] = { kind: 'video' };
                else media[id] = { kind: 'image', url: photo.src };
                addAtomic('MEDIA', { mediaItems: [{ mediaId: id }] });
            }
        }
    }

    let cover = null;
    const coverImage = post.querySelector('[data-testid="article-cover-image"] img');
    if (coverImage && coverImage.src) cover = { url: coverImage.src };

    return { title: title || '', cover: cover, blocks: blocks, entityMap: entityMap, media: media };
}

/**
 * 記事をマークダウンにして、ZIPに入れる画像の一覧を作る。
 * 返り値: { markdown, images: [{ url, path }], source: 'api' | 'dom' }
 */
async function buildArticleMarkdown(post, details) {
    if (XDOM.isNewPost(post)) return buildNewUiArticleMarkdown(post, details); // 新UIは、データだけから作る
    const tweetInfo = details.tweetInfo;
    const lookup = await requestLookup(tweetInfo.tweetId, { wantArticle: true });

    let article = lookup.article;
    let source = 'api';
    if (!article) {
        article = articleFromDom(post, tweetInfo.title);
        source = 'dom';
    }
    if (!article.title) article.title = tweetInfo.title || '';

    const embedded = collectEmbeddedPosts(post);
    const headerLines = [];
    if (details.postUrl) headerLines.push(details.postUrl);
    headerLines.push(`${tweetInfo.displayName} ${tweetInfo.username}`);
    headerLines.push(`Timestamp: ${XFN.formatDeviceAndUtc(tweetInfo.timestamp)}`);

    const result = XMD.renderArticle(article, {
        labels: markdownLabels(),
        headerLines: headerLines,
        getEmbedded: (tweetId) => embedded.get(String(tweetId)) || null
    });
    return { markdown: result.markdown, images: result.images, source: source };
}

/** マークダウン保存の対象か(設定がONで、記事のページ)。 */
async function shouldSaveMarkdown(post) {
    const isArticlePage = XDOM.isNewPost(post)
        ? isNewUiArticle(post)
        : !!post.querySelector('[data-testid="twitterArticleRichTextView"]');
    if (!isArticlePage) return false;
    try {
        const stored = await chrome.storage.local.get([XFN.STORAGE_KEYS.saveMarkdown]);
        return stored[XFN.STORAGE_KEYS.saveMarkdown] === true;
    } catch (e) {
        return false;
    }
}


// ---------------------------------------------------------------------------
// 引用ツイート(Quote)関連
// ---------------------------------------------------------------------------

/**
 * 要素内の <a> のうち、href が t.co の短縮URLになっているものを重複なしで列挙する。
 */
function collectTcoLinks(element) {
    const found = new Set();
    if (!element) return [];
    element.querySelectorAll('a[href]').forEach(a => {
        const href = (a.getAttribute('href') || '').trim();
        if (TCO_URL_RE.test(href)) found.add(href);
    });
    return Array.from(found);
}

/**
 * 自動翻訳が表示されている本文を、翻訳文と原文の両方にする。
 * 画面(DOM)の翻訳文は引用枠などで省略されていることがあるため、通信から取れた全文が長ければそちらを使う。
 * 通信から原文が取れなかった場合は、画面の翻訳文だけを返す。
 */
function formatTranslatedBody(domText, info) {
    const shown = (domText || '').trim();
    if (!info) return shown;

    const translated = (info.translated || '').trim();
    const original = (info.original || '').trim();
    const body = translated.length >= shown.length ? translated : shown;
    const normalize = (text) => text.replace(/\s+/g, ' ').trim();
    if (original && normalize(original) !== normalize(body)) {
        return `${body}\n\n${ORIGINAL_HEADER}\n${original}`;
    }
    return body;
}

// 本文同士を比べるための正規化。URLの省略表示や空白・省略記号の違いを吸収する。
function normalizeBodyForCompare(text) {
    return (text || '')
        .replace(/https?:\/\/\S+/g, '')
        .replace(/(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}(?:\/\S*)?/g, '')
        .replace(/[\s…]+/g, '')
        .toLowerCase();
}

/**
 * 通常表示の本文を決める。
 * 基本は画面(DOM)の本文を使い、通信側の本文が十分に長く、画面の本文と冒頭・末尾が一致する場合だけ
 * 通信側の全文を使う。これにより「さらに表示」や引用枠で省略された本文を補いつつ、
 * 投稿IDの取り違え、編集前の古い本文、削除済み引用の本文を採用しにくくする。
 */
function formatBody(domText, info, translated) {
    const shown = (domText || '').trim();
    if (translated) return formatTranslatedBody(shown, info);

    const full = info && typeof info.original === 'string' ? info.original.trim() : '';
    if (!shown || !full) return shown;
    if (full.length < shown.length + 20) return shown;

    const shownNorm = normalizeBodyForCompare(shown);
    const fullNorm = normalizeBodyForCompare(full);
    if (shownNorm.length < 20 || fullNorm.length <= shownNorm.length) return shown;

    const head = shownNorm.slice(0, 80);
    const tail = shownNorm.slice(-40);
    const headMatches = fullNorm.startsWith(head) || fullNorm.slice(0, 240).includes(head);
    const tailMatches = fullNorm.includes(tail);
    return headMatches && tailMatches ? full : shown;
}

/** 「英語からの翻訳」「原文を表示」など、翻訳文が表示されていることを示す表示か。 */
function isTranslationLabelText(text) {
    const normalized = (text || '').replace(/\s+/g, ' ').trim();
    return normalized.length <= 80
        && (/からの翻訳/.test(normalized)
            || /原文を表示/.test(normalized)
            || /^Translated from\b/i.test(normalized)
            || /^Show original$/i.test(normalized));
}

/** 範囲の中に、翻訳文が表示されていることを示す表示があるか。excluded の中は見ない。 */
function hasTranslationLabel(scope, excluded) {
    if (!scope) return false;
    for (const el of scope.querySelectorAll('button, div, span')) {
        if (excluded && excluded.contains(el)) continue;
        if (isTranslationLabelText(el.textContent)) return true;
    }
    return false;
}

/**
 * 引用ブロック(post 内に埋め込まれた引用元ポスト)の情報をDOMから取り出す。
 * 引用ブロックは <a> ではなく <div role="link" tabindex="0"> で、
 * その中に User-Name / tweetText が入っている。
 * 引用ブロックが無い(または削除済み・非公開などで投稿者情報が無い)場合は null。
 *
 * 引用元の本文中のURLは、画面の短縮表示ではなく、
 * 完全なURLにする。
 *   - 引用ブロックの中のリンクは <a> ではなく <span> で描画される(入れ子の <a> を作れないため)。
 *     この場合は <span> の中の非表示部分から完全なURLを復元する(restoreUrlFromSpan を参照)。
 *   - もし <a href="https://t.co/..."> で描画されていた場合は、linkMap(inject.js が
 *     通信レスポンスから得た t.co -> 元のURL の対応)で元のURLにする。
 */
function extractQuoteInfo(post, linkMap) {
    const userNames = post.querySelectorAll('[data-testid="User-Name"]');
    // 1つ目は外側ポストの投稿者、2つ目以降が引用元の投稿者
    if (userNames.length < 2) return null;

    const quoteUser = userNames[1];
    const block = quoteUser.closest('div[role="link"]');
    // 引用ブロックが見つからない、または外側ポストの投稿者まで包んでしまっている場合は引用なし扱い
    if (!block || !post.contains(block) || block.contains(userNames[0])) return null;

    // 表示名(引用側の User-Name には <a> が無いので、最初の div[dir="ltr"] が表示名)
    const nameElement = quoteUser.querySelector('div[dir="ltr"]');
    const displayName = nameElement ? (getCombinedTextWithEmojis(nameElement).trim() || 'Unknown') : 'Unknown';

    // @ユーザー名(表示名自体が "@xxx" の形でも誤認しないよう、表示名の要素内は除外)
    let username = '@unknown';
    for (const span of quoteUser.querySelectorAll('span')) {
        if (nameElement && nameElement.contains(span)) continue;
        const text = span.textContent.trim();
        if (/^@\w+$/.test(text)) {
            username = text;
            break;
        }
    }

    // 投稿日時(取れなければ null。現在時刻などで代用はしない)
    let timestamp = null;
    const timeElement = quoteUser.querySelector('time');
    const dateTime = timeElement ? timeElement.getAttribute('datetime') : null;
    if (dateTime) {
        const t = new Date(dateTime).getTime();
        if (!isNaN(t)) timestamp = t;
    }

    // 本文(引用元の本文だけ、リンクを完全なURLにする)
    const tweetTextView = block.querySelector('[data-testid="tweetText"]');
    const text = tweetTextView ? getCombinedTextWithEmojis(tweetTextView, linkMap, true).trim() : '';
    const translated = hasTranslationLabel(block, null);

    // 本文中のt.coリンク(元のURLへの変換を問い合わせる対象)
    const tcoLinks = collectTcoLinks(tweetTextView);

    return { block, displayName, username, timestamp, text, translated, tcoLinks };
}


// ---------------------------------------------------------------------------
// inject.js(MAIN world)への問い合わせ: 引用元URL / カードの元URL / t.co の元URL
// ---------------------------------------------------------------------------

/**
 * 引用元のURLが正しい形式のときだけ受け入れる(それ以外は null)。
 */
function sanitizeQuoteUrl(url) {
    if (typeof url !== 'string') return null;
    return /^https:\/\/x\.com\/[^/\s]+\/status\/\d+$/.test(url) ? url : null;
}

/**
 * カードの元URLが http(s) の正しい形式のときだけ受け入れる(それ以外は null)。
 */
function sanitizeCardUrl(url) {
    if (typeof url !== 'string') return null;
    return /^https?:\/\/\S+$/.test(url) ? url : null;
}

// inject.js から受け取った記事データが、markdown.js の入力の形になっているか確かめる(違えば null)
function sanitizeArticle(article) {
    if (!article || typeof article !== 'object') return null;
    if (!Array.isArray(article.blocks) || article.blocks.length === 0) return null;
    if (!Array.isArray(article.entityMap) || typeof article.media !== 'object' || article.media === null) return null;
    return article;
}

/**
 * t.co に対応する元のURLが http(s) の正しい形式のときだけ受け入れる。
 * 問い合わせたt.coに対する応答だけを採用する。
 */
function sanitizeExpanded(expanded, requestedTco) {
    const result = {};
    if (!expanded || typeof expanded !== 'object') return result;
    for (const tco of requestedTco) {
        const value = expanded[tco];
        if (typeof value === 'string' && /^https?:\/\/\S+$/.test(value) && value !== tco) {
            result[tco] = value;
        }
    }
    return result;
}

/**
 * inject.js から受け取った自動翻訳の翻訳文と原文が、文字列の組になっているか確かめる。
 * 問い合わせたツイートIDに対する応答だけを採用する。
 */
function sanitizeTranslations(translations, requestedIds) {
    const result = {};
    if (!translations || typeof translations !== 'object') return result;
    for (const id of requestedIds) {
        const info = translations[String(id)];
        if (info && typeof info.translated === 'string' && typeof info.original === 'string') {
            result[String(id)] = { translated: info.translated, original: info.original };
        }
    }
    return result;
}

/**
 * inject.js から受け取った編集履歴を、安全な形にする。
 * 問い合わせたツイートIDに対する応答だけを採用し、自分自身を含む2件以上の一覧だけを使う。
 */
function sanitizeEditHistories(editHistories, requestedIds) {
    const result = {};
    if (!editHistories || typeof editHistories !== 'object') return result;
    for (const id of requestedIds) {
        const raw = editHistories[String(id)];
        if (!Array.isArray(raw)) continue;
        const ids = [];
        let valid = true;
        for (const value of raw) {
            const versionId = String(value);
            if (!/^\d+$/.test(versionId)) { valid = false; break; }
            if (!ids.includes(versionId)) ids.push(versionId);
        }
        if (valid && ids.length >= 2 && ids.includes(String(id))) {
            result[String(id)] = ids;
        }
    }
    return result;
}

/**
 * 編集履歴を、Timestamp の直後に入れる行にする。
 * 各版の本文は入れず、日時とアドレスだけを初回版から最新版の順に出す。
 */
function formatEditHistoryLines(username, tweetId, lookup) {
    const ids = lookup && lookup.editHistories ? lookup.editHistories[String(tweetId)] : null;
    if (!Array.isArray(ids) || ids.length < 2) return [];
    const account = String(username || '').replace(/^@/, '');
    if (!account) return [];
    const lines = ['Edit history:'];
    for (const id of ids) {
        const timestamp = XFN.timestampFromTweetId(id);
        const when = timestamp !== null ? XFN.formatDeviceAndUtc(timestamp) : '';
        lines.push(`- ${when} https://x.com/${account}/status/${id}`.replace('-  ', '- '));
    }
    return lines;
}

/**
 * inject.js に、次のものを1回の問い合わせでまとめて尋ねる。
 *   (1) 外側ツイートIDに対応する引用元URL        (wantQuote)
 *   (2) 外側ツイートIDに対応するカード(埋め込み)の元URL (wantCard)
 *   (3) t.co に対応する元URL                     (tcoList)
 *   (4) 自動翻訳の翻訳文と原文                   (translationIds)
 *   (5) 編集履歴の投稿ID一覧                     (editHistoryIds)
 * 見つからない・応答が無い場合は空の結果を返す(reject はしない)。
 */
function requestLookup(tweetId, options) {
    return new Promise((resolve) => {
        const empty = { quoteUrl: null, cardUrl: null, expanded: {}, article: null, articleExtras: sanitizeArticleExtras(null), translations: {}, editHistories: {} };
        const hasId = !!tweetId && tweetId !== 'undefined';
        const askQuote = hasId && !!options.wantQuote;
        const askCard = hasId && !!options.wantCard;
        const askArticle = hasId && !!options.wantArticle;
        const tcoList = options.tcoList || [];
        const translationIds = Array.from(new Set((options.translationIds || [])
            .map((id) => String(id))
            .filter((id) => /^\d+$/.test(id))));
        const editHistoryIds = Array.from(new Set((options.editHistoryIds || [])
            .map((id) => String(id))
            .filter((id) => /^\d+$/.test(id))));
        if (!askQuote && !askCard && !askArticle && tcoList.length === 0 && translationIds.length === 0 && editHistoryIds.length === 0) {
            resolve(empty);
            return;
        }

        const reqId = Math.random().toString(36).slice(2) + Date.now().toString(36);
        let finished = false;
        let timer = null;

        const finish = (value) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            window.removeEventListener('message', onMessage);
            resolve(value);
        };

        const onMessage = (event) => {
            if (event.source !== window) return;
            const data = event.data;
            if (data && data.__xpcb === 'res' && data.reqId === reqId) {
                finish({
                    quoteUrl: askQuote ? sanitizeQuoteUrl(data.url) : null,
                    cardUrl: askCard ? sanitizeCardUrl(data.cardUrl) : null,
                    expanded: sanitizeExpanded(data.expanded, tcoList),
                    article: askArticle ? sanitizeArticle(data.article) : null,
                    articleExtras: sanitizeArticleExtras(askArticle ? data.articleExtras : null),
                    translations: sanitizeTranslations(data.translations, translationIds),
                    editHistories: sanitizeEditHistories(data.editHistories, editHistoryIds)
                });
            }
        };

        window.addEventListener('message', onMessage);
        timer = setTimeout(() => finish(empty), LOOKUP_TIMEOUT_MS);

        const request = { __xpcb: 'req', reqId: reqId };
        if (askQuote || askCard) request.id = String(tweetId);
        if (askCard) request.card = true;
        if (askArticle) request.article = String(tweetId);
        if (tcoList.length > 0) request.tco = tcoList;
        if (translationIds.length > 0) request.translations = translationIds;
        if (editHistoryIds.length > 0) request.editHistories = editHistoryIds;
        window.postMessage(request, location.origin);
    });
}

/**
 * テキスト中の「t.co だけの行」に含まれる t.co を重複なしで列挙する。
 */
function findStandaloneTcoUrls(text) {
    const found = new Set();
    for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (TCO_URL_RE.test(trimmed)) found.add(trimmed);
    }
    return Array.from(found);
}

/**
 * 「t.co だけの行」の次の行に、対応する元のURLを追加する(t.co の行はそのまま残す)。
 * 対応する元URLが無い t.co には何も足さない。
 */
function appendExpandedUrls(text, expanded) {
    if (!expanded || Object.keys(expanded).length === 0) return text;
    const lines = [];
    for (const line of text.split('\n')) {
        lines.push(line);
        const trimmed = line.trim();
        if (TCO_URL_RE.test(trimmed) && expanded[trimmed]) {
            lines.push(expanded[trimmed]);
        }
    }
    return lines.join('\n');
}

/**
 * ポスト情報を取得する。
 *  - 引用ツイートなら、引用元URLを inject.js に問い合わせて含める
 *  - 引用元の本文中のリンクは、完全な元のURLにする
 *  - リンク(<a>)が無いカード(YouTubeなどの埋め込み)なら、そのURLを問い合わせて含める
 *  - 「t.co だけの行」(リンクカードのURL行など)があれば、その次の行に元のURLを追加する
 * 上のどれにも当てはまらないポストでは問い合わせを行わず、従来と同じ出力になる。
 */
async function getTweetDetails(post) {
    const details = extractTweetDetails(post, null);
    const tweetId = details.tweetInfo.tweetId;
    const hasId = tweetId !== 'undefined';

    // 新UIの記事のページは、記事のデータから作る(取れなければ、通常のポストとして続ける)
    if (hasId && XDOM.isNewPost(post) && isNewUiArticle(post)) {
        const articleDetails = await getNewUiArticleDetails(post, details);
        if (articleDetails) return articleDetails;
    }

    const needQuoteUrl = details.hasQuote && hasId;
    const needCardUrl = details.needsCardUrl && hasId;
    const translationIds = details.translationIds || [];
    const tcoList = Array.from(new Set(
        findStandaloneTcoUrls(details.textContent).concat(details.quoteTcoLinks)
    ));
    if (!needQuoteUrl && !needCardUrl && tcoList.length === 0 && translationIds.length === 0) {
        return details;
    }

    const lookup = await requestLookup(tweetId, {
        wantQuote: needQuoteUrl,
        wantCard: needCardUrl,
        tcoList: tcoList,
        translationIds: translationIds,
        editHistoryIds: translationIds
    });

    // 旧UIでは、引用元の投稿IDが引用元URLを取るまで分からない。
    // 引用ポストがある場合は、そのIDで翻訳文と原文をもう一度尋ねる。
    if (details.quoteBodyLookupNeeded && lookup.quoteUrl) {
        const quoteIdMatch = /\/status\/(\d+)$/.exec(lookup.quoteUrl);
        if (quoteIdMatch && (!lookup.translations[quoteIdMatch[1]] || !lookup.editHistories[quoteIdMatch[1]])) {
            const quoteLookup = await requestLookup(tweetId, {
                translationIds: [quoteIdMatch[1]],
                editHistoryIds: [quoteIdMatch[1]]
            });
            Object.assign(lookup.translations, quoteLookup.translations);
            Object.assign(lookup.editHistories, quoteLookup.editHistories);
        }
    }

    const hasAnything = lookup.quoteUrl || lookup.cardUrl || Object.keys(lookup.expanded).length > 0
        || Object.keys(lookup.translations).length > 0 || Object.keys(lookup.editHistories).length > 0;
    const result = hasAnything ? extractTweetDetails(post, lookup) : details;
    result.textContent = appendExpandedUrls(result.textContent, lookup.expanded);
    return result;
}


// ---------------------------------------------------------------------------
// 新UI(data-testid が無い画面)用の取り出し処理
//
// 旧UIの処理(extractTweetDetails 以下)は data-testid(User-Name・tweetText・card.wrapper など)に頼っているため、
// 新UIの投稿は、ここで別に取り出す。出力の形(行の並び)は旧UIと同じにそろえてある。
//   - 投稿のURL・ID・ユーザー名・表示名は xdom.js の XDOM.extractNewInfo で取る
//   - 投稿時刻は <time> が無いので、投稿ID(Snowflake ID)から求める
//   - 本文は div[dir="auto"][lang]。自動翻訳が表示されているときは lang が無くなり、
//     直前に「英語からの翻訳」「原文を表示」の表示が付く
//   - リンクカードは、本文の外にある t.co へのリンク(<a>)
//   - 引用ポストは div[role="link"][tabindex="0"][data-href]。引用元のURLは data-href にあるので、通信への問い合わせは不要
// ---------------------------------------------------------------------------

// 投稿そのもののURLの形(/ユーザー名/status/ID)
const NEW_UI_STATUS_PATH = /^\/([^/]+)\/status\/(\d+)\/?$/;
// 引用ポスト(の枠)
const NEW_UI_QUOTE_SELECTOR = `${XDOM.EMBED_SELECTOR}[data-href*="/status/"]`;

/**
 * 新UI: 本文らしい div か。
 * 原文表示では lang が付き、自動翻訳表示では lang が無くなる。どちらも whitespace-pre-wrap が付く。
 * 表示名の div には whitespace-pre-wrap が無いので、ここで区別できる。
 */
function isNewUiBodyDiv(div) {
    return div.tagName === 'DIV'
        && div.getAttribute('dir') === 'auto'
        && div.classList.contains('whitespace-pre-wrap');
}

/** 新UI: 本文の直前にある「英語からの翻訳」「原文を表示」などから、翻訳文が表示されているかを見る。 */
function isNewUiTranslatedBody(div) {
    let prev = div.previousElementSibling;
    if (prev && isTranslationLabelText(prev.textContent)) return true;
    // 原文表示の本文には lang が付く。自動翻訳表示では lang が無くなる。
    return !div.hasAttribute('lang');
}

/**
 * 新UI: 範囲の中の最初の本文を { div, textElement, translated } で返す(無ければ null)。
 * タイムラインでは、本文(span[id$="-text"])と同じ div の中に「さらに表示」のボタンがあるので、
 * ボタンを含めないよう、textElement には span のほうを入れる。
 */
function findNewUiBody(scope, shouldSkip) {
    for (const div of scope.querySelectorAll('div[dir="auto"]')) {
        if (!isNewUiBodyDiv(div)) continue;
        if (shouldSkip && shouldSkip(div)) continue;
        return {
            div: div,
            textElement: div.querySelector(':scope > span[id$="-text"]') || div,
            translated: isNewUiTranslatedBody(div)
        };
    }
    // 画面構造が変わって whitespace-pre-wrap が無くなった場合の代わり(原文表示だけでも取る)
    for (const div of scope.querySelectorAll('div[dir="auto"][lang]')) {
        if (shouldSkip && shouldSkip(div)) continue;
        return {
            div: div,
            textElement: div.querySelector(':scope > span[id$="-text"]') || div,
            translated: false
        };
    }
    return null;
}

/** 新UI: 投稿そのものの本文を返す。引用・埋め込みの枠と記事の中のものは対象外。 */
function findNewUiPostBody(post) {
    return findNewUiBody(post, (div) =>
        XDOM.isInsideEmbed(post, div) || !!div.closest('[data-article-part]'));
}

/**
 * 新UI: 引用ポストの情報を取り出す。引用ポストが無ければ null。
 * 戻り値は { url, displayName, username, timestamp, text, tcoLinks }。
 */
function extractNewUiQuote(post, linkMap) {
    const block = post.querySelector(NEW_UI_QUOTE_SELECTOR);
    return block ? readNewUiEmbeddedFrame(block, linkMap) : null;
}

/** 新UI: 引用ポスト(または記事に埋め込まれたポスト)の枠から、情報を取り出す。取れなければ null。 */
function readNewUiEmbeddedFrame(block, linkMap) {
    const match = NEW_UI_STATUS_PATH.exec(new URL(block.getAttribute('data-href'), location.origin).pathname);
    if (!match) return null;

    const body = findNewUiBody(block, null);
    const textElement = body ? body.textElement : null;

    // 表示名は、本文ではない最初の div[dir="auto"]
    // (自動翻訳表示の本文にも lang が無いので、本文の div 自体は除く)
    const nameElement = Array.from(block.querySelectorAll('div[dir="auto"]'))
        .find((div) => !body || div !== body.div);
    const displayName = nameElement ? (getCombinedTextWithEmojis(nameElement).trim() || 'Unknown') : 'Unknown';

    // 引用元の本文だけ、リンクを完全なURLにする(旧UIの引用と同じ扱い)
    const text = textElement ? getCombinedTextWithEmojis(textElement, linkMap, true).trim() : '';

    return {
        id: match[2],
        url: `https://x.com/${match[1]}/status/${match[2]}`,
        displayName: displayName,
        username: '@' + match[1],
        timestamp: XFN.timestampFromTweetId(match[2]),
        text: text,
        translated: !!(body && body.translated),
        tcoLinks: collectTcoLinks(textElement)
    };
}

/**
 * 新UI: extractTweetDetails と同じ形({ tweetInfo, textContent, hasQuote, needsCardUrl, quoteTcoLinks, postUrl })で返す。
 * hasQuote は、引用元のURLを通信から取る必要があるかどうか。新UIでは画面から取れるので、常に false。
 */
function extractNewUiTweetDetails(post, lookup) {
    const linkMap = lookup ? lookup.expanded : null;
    const info = XDOM.extractNewInfo(post);

    const tweetId = info ? info.tweetId : 'undefined';
    const username = info ? '@' + info.username : '@unknown';
    const displayName = info ? info.displayName : 'Unknown';
    const postUrl = info ? `${location.origin}/${info.username}/status/${info.tweetId}` : '';

    // 投稿時刻は画面に無いので、投稿IDから求める。それも無理なら現在時刻で代用する(旧UIと同じ)
    const fromId = info ? XFN.timestampFromTweetId(tweetId) : null;
    const tweetInfo = {
        timestamp: fromId !== null ? fromId : Date.now(),
        tweetId: tweetId,
        username: username,
        displayName: displayName,
        title: '' // 記事のタイトル(記事は未対応。通常の投稿として扱う)
    };

    const textContentParts = [];
    if (postUrl) textContentParts.push(postUrl);
    textContentParts.push(`${displayName} ${username}`);
    textContentParts.push(`Timestamp: ${XFN.formatDeviceAndUtc(tweetInfo.timestamp)}`);
    textContentParts.push(...formatEditHistoryLines(username, tweetId, lookup));

    const body = findNewUiPostBody(post);
    const textElement = body ? body.textElement : null;
    const domText = textElement ? getCombinedTextWithEmojis(textElement).trim() : '';
    const translations = lookup ? lookup.translations : {};
    const postText = formatBody(domText, translations[tweetId], !!(body && body.translated));
    textContentParts.push('\n' + postText);

    // リンクカード: 本文の外にある t.co へのリンク。href(t.co)をそのまま入れる。
    // 元のURLへの置き換えは、旧UIと同じく「t.co だけの行」の処理(getTweetDetails)が行う。
    const cardLink = Array.from(post.querySelectorAll('a[href^="https://t.co/"]'))
        .find(a => !XDOM.isInsideEmbed(post, a) && !(textElement && textElement.contains(a)));
    if (cardLink) {
        textContentParts.push(new URL(cardLink.href, location.href).href);
    }

    // 引用ポスト
    const quote = extractNewUiQuote(post, linkMap);
    if (quote) {
        textContentParts.push('\n' + QUOTE_HEADER + '\n'); // 前後に空行を1行ずつ
        textContentParts.push(quote.url);
        textContentParts.push(`${quote.displayName} ${quote.username}`);
        if (quote.timestamp !== null) {
            textContentParts.push(`Timestamp: ${XFN.formatDeviceAndUtc(quote.timestamp)}`);
        }
        textContentParts.push(...formatEditHistoryLines(quote.username, quote.id, lookup));
        const quoteText = formatBody(quote.text, translations[quote.id], quote.translated);
        textContentParts.push('\n' + quoteText);
    }

    const translationIds = [];
    if (/^\d+$/.test(tweetId)) translationIds.push(tweetId);
    if (quote) translationIds.push(quote.id);

    return {
        tweetInfo: tweetInfo,
        textContent: textContentParts.join('\n'),
        hasQuote: false,
        needsCardUrl: false,
        quoteTcoLinks: quote ? quote.tcoLinks : [],
        postUrl: postUrl,
        translationIds: translationIds,
        quoteBodyLookupNeeded: false
    };
}

function extractTweetDetails(post, lookup) {
    // 新UI(data-testid が無い画面)は、専用の取り出し処理へ
    if (XDOM.isNewPost(post)) {
        return extractNewUiTweetDetails(post, lookup);
    }
    const quoteUrl = lookup ? lookup.quoteUrl : null;
    const cardUrl = lookup ? lookup.cardUrl : null;
    const linkMap = lookup ? lookup.expanded : null;
    const translations = lookup ? lookup.translations : {};

    const tweetInfo = {};
    const textContentParts = [];

    // 引用ブロック(あれば)。外側ポストのパーマリンク判定から除外するために先に取得する
    const quote = extractQuoteInfo(post, linkMap);

    // --- Step A: Common Metadata Extraction ---
    const permalinkAnchors = Array.from(post.querySelectorAll('a[href*="/status/"]'))
        .filter(a => a.querySelector('time'))
        .filter(a => !(quote && quote.block.contains(a)));
    const mainPermalinkAnchor = permalinkAnchors.length > 0 ? permalinkAnchors[permalinkAnchors.length - 1] : null;

    let postUrl = '';
    let username = '@unknown';
    let displayName = 'Unknown';
    let tweetId = 'undefined';

    if (mainPermalinkAnchor) {
        postUrl = new URL(mainPermalinkAnchor.href, location.href).href.replace( /\/photo\/\d+$/, '');
        const pathParts = new URL(postUrl).pathname.split('/');
        const statusIndex = pathParts.indexOf('status');
        if (statusIndex > 1) {
            username = '@' + pathParts[statusIndex - 1];
            tweetId = pathParts[statusIndex + 1];
        }

        const timeElement = mainPermalinkAnchor.querySelector('time');
        if (timeElement) {
            const dateTime = timeElement.getAttribute('datetime');
            tweetInfo.timestamp = new Date(dateTime).getTime();
        }
    }

    // 画面から投稿時刻を取れなかった場合は、投稿ID(Snowflake ID)から求める。それも無理なら現在時刻で代用する。
    if (!tweetInfo.timestamp || isNaN(tweetInfo.timestamp)) {
        const fromId = XFN.timestampFromTweetId(tweetId);
        tweetInfo.timestamp = fromId !== null ? fromId : Date.now();
    }

    tweetInfo.tweetId = tweetId;
    tweetInfo.username = username;

    const userInfoElement = post.querySelector('[data-testid="User-Name"]');
    if (userInfoElement) {
        const nameContainer = userInfoElement.querySelector('a div[dir="ltr"]');
        displayName = nameContainer ? getCombinedTextWithEmojis(nameContainer).trim() : 'Unknown';
    }
    tweetInfo.displayName = displayName;

    // --- Assemble COMMON textContentParts ---
    if(postUrl) textContentParts.push(postUrl);
    textContentParts.push(`${displayName} ${username}`);
    textContentParts.push(`Timestamp: ${XFN.formatDeviceAndUtc(tweetInfo.timestamp)}`);   // 端末の時刻とUTCを併記
    textContentParts.push(...formatEditHistoryLines(username, tweetId, lookup));


    // --- Step B & C: Branch for Article vs. Tweet Body ---
    const articleView = post.querySelector('[data-testid="twitterArticleRichTextView"]');
    // 本体に本文が無く、引用ポストにだけ本文がある場合に、引用元の本文を本体と取り違えない
    const tweetTextView = Array.from(post.querySelectorAll('[data-testid="tweetText"]'))
        .find((el) => !(quote && quote.block.contains(el))) || null;
    const mainTranslated = !articleView && hasTranslationLabel(post, quote ? quote.block : null);
    let hasQuote = false;
    let needsCardUrl = false;

    if (articleView) { // It's an article
        // --- Article Title Extraction ---
        let articleTitle = '';
        const titleElement = post.querySelector('[data-testid="twitter-article-title"]');
        if (titleElement) {
            // Use the combined text helper to handle emojis in titles
            articleTitle = getCombinedTextWithEmojis(titleElement).trim();
        } else {
            // Fallback: Use common class names but exclude buttons (e.g., "Buy" button)
            const candidateSpans = post.querySelectorAll('span.css-1jxf684.r-bcqeeo.r-1ttztb7.r-qvutc0.r-1tl8opc');
            for (const span of candidateSpans) {
                // Skip if inside user name block or inside a button
                if (!span.closest('[data-testid="User-Name"]') && !span.closest('[role="button"]')) {
                    articleTitle = span.textContent.trim();
                    break;
                }
            }
        }
        
        tweetInfo.title = articleTitle;
        if (articleTitle) {
            textContentParts.push('\nTitle: ' + articleTitle + '\n');
        }

        const articleText = extractArticleBodyText(post);
        textContentParts.push('\n' + articleText);

    } else { // It's a standard tweet
        tweetInfo.title = ''; // Ensure title is blank for non-articles

        const domText = tweetTextView ? getCombinedTextWithEmojis(tweetTextView).trim() : '';
        const postText = formatBody(domText, translations[tweetId], mainTranslated);
        textContentParts.push('\n' + postText);

        const cardLinkElement = post.querySelector('[data-testid="card.wrapper"] a');
        if (cardLinkElement && cardLinkElement.href) {
            const externalUrl = new URL(cardLinkElement.href, location.href).href;
            textContentParts.push(externalUrl);
        } else {
            // リンク(<a>)が無いカード(YouTubeなどのプレーヤー型の埋め込み)。
            // 画面上にURLが無いので、inject.js が通信レスポンスから得た元のURLを入れる。
            // 引用ブロックの中のカードは、外側ポストのものではないので対象外。
            const hasOwnCard = Array.from(post.querySelectorAll('[data-testid="card.wrapper"]'))
                .some(wrapper => !(quote && quote.block.contains(wrapper)));
            if (hasOwnCard) {
                needsCardUrl = true;
                if (cardUrl) textContentParts.push(cardUrl); // 取れなかった場合は何も足さない
            }
        }

        // --- 引用ツイートの場合: 引用元URL + 引用元のポスト情報を追記 ---
        if (quote) {
            hasQuote = true;
            textContentParts.push('\n' + QUOTE_HEADER + '\n'); // 前後に空行を1行ずつ
            if (quoteUrl) textContentParts.push(quoteUrl); // URLが取れなかった場合はこの行だけ省略
            textContentParts.push(`${quote.displayName} ${quote.username}`);
            // 引用元の投稿時刻が画面から取れなかった場合は、引用元URLの投稿IDから求める
            let quoteTimestamp = quote.timestamp;
            if (quoteTimestamp === null && quoteUrl) {
                const idMatch = /\/status\/(\d+)/.exec(quoteUrl);
                if (idMatch) quoteTimestamp = XFN.timestampFromTweetId(idMatch[1]);
            }
            if (quoteTimestamp !== null) {
                textContentParts.push(`Timestamp: ${XFN.formatDeviceAndUtc(quoteTimestamp)}`);
            }
            const quoteIdMatch = quoteUrl ? /\/status\/(\d+)$/.exec(quoteUrl) : null;
            if (quoteIdMatch) {
                textContentParts.push(...formatEditHistoryLines(quote.username, quoteIdMatch[1], lookup));
            }
            const quoteText = formatBody(
                quote.text,
                quoteIdMatch ? translations[quoteIdMatch[1]] : null,
                quote.translated
            );
            textContentParts.push('\n' + quoteText);
        }
    }

    const translationIds = [];
    if (/^\d+$/.test(tweetId)) translationIds.push(tweetId);
    if (quote && quoteUrl) {
        const quoteIdMatch = /\/status\/(\d+)$/.exec(quoteUrl);
        if (quoteIdMatch) translationIds.push(quoteIdMatch[1]);
    }

    return {
        tweetInfo: tweetInfo,
        textContent: textContentParts.join('\n'),
        hasQuote: hasQuote,
        needsCardUrl: needsCardUrl,
        quoteTcoLinks: quote ? quote.tcoLinks : [],
        postUrl: postUrl,
        translationIds: translationIds,
        quoteBodyLookupNeeded: !!quote
    };
}

/**
 * Xは、引用ブロックの中のURLを <a> ではなく <span> で描画する
 * (引用ブロック自体がリンクなので、<a> を入れ子にできないため)。
 * 画面には末尾が「…」の短縮表示だけが見えるが、非表示部分(aria-hidden の子 <span>)に
 * URLの前半(https://)や後半が入っている。省略記号(…)を除いてつなぐと完全なURLになる。
 *
 * 先頭の子が aria-hidden で「http(s)://」から始まる <span> だけをURLとみなす。
 * メンションやハッシュタグの <span> には該当しないので、そのまま扱われる。
 * 復元できなければ null を返す(呼び出し側は従来どおりの処理に進む)。
 */
function restoreUrlFromSpan(node) {
    const first = node.firstElementChild;
    if (!first || first.tagName !== 'SPAN' || first.getAttribute('aria-hidden') !== 'true') return null;
    if (!/^https?:\/\//.test(first.textContent.trim())) return null;

    let url = '';
    node.childNodes.forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) {
            url += child.textContent;
        } else if (child.nodeType === Node.ELEMENT_NODE) {
            const text = child.textContent;
            // 省略記号だけの非表示部分は、URLの一部ではないので除く
            if (child.getAttribute('aria-hidden') === 'true' && text.trim() === '…') return;
            url += text;
        }
    });

    url = url.replace(/\s+/g, ''); // URLに空白は含まれない
    return /^https?:\/\/\S+$/.test(url) ? url : null;
}

/**
 * 要素内のテキストを、絵文字(画像のalt)を含めて取り出す。
 *
 * 引用元の本文のときだけ、リンクを完全なURLにする:
 *   linkMap({ t.coのURL: 元のURL })    … href が t.co の <a> を、元の完全なURLに置き換える
 *   restoreUrls (true)                  … <span> で描画されたURLを、非表示部分から完全なURLに復元する
 * どちらも渡さなければ従来どおり(画面の表示テキスト)。
 */
function getCombinedTextWithEmojis(element, linkMap, restoreUrls) {
    let combinedText = '';
    if (!element) return combinedText;
    element.childNodes.forEach(node => {
        if (node.nodeType === Node.TEXT_NODE) {
            combinedText += node.textContent;
        } else if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.tagName === 'A') { 
                const href = (node.getAttribute('href') || '').trim();
                const fullUrl = (linkMap && TCO_URL_RE.test(href)) ? linkMap[href] : null;
                if (fullUrl) {
                    combinedText += fullUrl;
                } else {
                    let linkText = node.innerText;
                    linkText = linkText.replace(/[\r\n]/g, '').replace(/…/g, '').trim();
                    combinedText += linkText;
                }
            } else if (node.tagName === 'IMG' && node.alt) {
                combinedText += node.alt;
            } else {
                const restoredUrl = (restoreUrls && node.tagName === 'SPAN') ? restoreUrlFromSpan(node) : null;
                if (restoredUrl) {
                    combinedText += restoredUrl;
                } else if (node.tagName !== 'SPAN' || !node.hasAttribute('aria-hidden')) {
                    combinedText += getCombinedTextWithEmojis(node, linkMap, restoreUrls);
                }
            }
        }
    });
    return combinedText;
}
