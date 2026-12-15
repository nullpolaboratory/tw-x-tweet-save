// ファイル名の組み立て(テンプレートの検証・置換)は filename.js(XFN)が担当する。
importScripts('filename.js', 'history.js');

// 履歴(「済み」マーク)の書き換え依頼(Shift+クリック・オプションページ)を受け付ける
XHIST.installMessageHandler();

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "saveText") {
        const { tweetInfo, textContent } = request;

        // ダウンロード日時は、保存操作を受け取った時点で決める
        const downloadTimestamp = Date.now();

        saveText(tweetInfo, textContent, downloadTimestamp)
            .then(sendResponse)
            .catch((err) => sendResponse({ status: "failed", error: String(err) }));

        return true;
    }

    if (request.action === "saveMarkdownZip") {
        const { tweetInfo, markdown, images } = request;
        const downloadTimestamp = Date.now();

        saveMarkdownZip(tweetInfo, markdown, images, downloadTimestamp)
            .then(sendResponse)
            .catch((err) => sendResponse({ status: "failed", error: String(err && err.message || err) }));

        return true;
    }
});

function recordHistory(tweetInfo) {
    if (!tweetInfo || tweetInfo.tweetId == null) return;
    XHIST.add(String(tweetInfo.tweetId)).catch((e) => console.warn('Failed to record the history:', e));
}

async function saveText(tweetInfo, textContent, downloadTimestamp) {
    // テキスト保存は1回で1ファイルなので、連番が無くても同名にはならない(multiFile: false)
    const settings = await XFN.loadSettings({ multiFile: false });

    const filename = generateFilename(settings.template, tweetInfo, downloadTimestamp, settings.timeZone);

    // 設定でONのときだけ、末尾に空行を3行あけて、保存した時刻(端末の時刻とUTCを併記)を入れる
    let body = textContent;
    if (settings.appendSaveTime) {
        body = textContent + '\n\n\n\n' + 'Saved: ' + XFN.formatDeviceAndUtc(downloadTimestamp) + '\n';
    }
    const dataUrl = 'data:text/plain;charset=utf-8,' + encodeURIComponent(body);

    // 履歴(「済み」マーク)には、ダウンロードの要求を出す時点で記録する。
    // 保存ダイアログが出る設定でキャンセルしても「済み」になる(その場合は、Shift+クリックなどで解除できる)。
    recordHistory(tweetInfo);

    return new Promise((resolve) => {
        chrome.downloads.download({
            url: dataUrl,
            filename: filename,
            saveAs: settings.saveAs
        }, () => {
            if (chrome.runtime.lastError) {
                console.error(`Download failed for ${filename}:`, chrome.runtime.lastError.message);
                resolve({ status: "failed", error: chrome.runtime.lastError.message });
            } else {
                resolve({ status: "success" });
            }
        });
    });
}

function generateFilename(template, tweetInfo, downloadTimestamp, timeZone) {
    return XFN.generateFilename(template, {
        displayName: tweetInfo.displayName || tweetInfo.username,
        account: tweetInfo.username,
        tweetId: tweetInfo.tweetId,
        postTimestamp: tweetInfo.timestamp,
        downloadTimestamp: downloadTimestamp,
        serial: 1
    }, 'txt', { multiFile: false, timeZone: timeZone });
}


// ---------------------------------------------------------------------------
// マークダウン保存(記事): マークダウンと画像を1つのZIPにして保存する
// ---------------------------------------------------------------------------
// service worker では Blob のURLを作れないので、画像の取得とZIPの作成は、
// 非表示ページ(offscreen.html)に任せる。ここでは、その結果のURLをダウンロードするだけ。

const OFFSCREEN_URL = 'offscreen.html';
const downloadBlobIds = new Map();   // ダウンロードID -> 保存が終わったら閉じるための目印

async function ensureOffscreenDocument() {
    try {
        await chrome.offscreen.createDocument({
            url: OFFSCREEN_URL,
            reasons: ['BLOBS'],
            justification: 'Build a ZIP file (Markdown and images) and create a Blob URL to download it.'
        });
    } catch (e) {
        // すでに作成済みの場合のエラーは無視する。それ以外は、後続の通信が失敗して分かる
        if (!/single offscreen|already exists|Only a single/i.test(String(e && e.message))) throw e;
    }
}

function sendToOffscreen(message) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(message, (response) => {
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
            } else {
                resolve(response);
            }
        });
    });
}

async function saveMarkdownZip(tweetInfo, markdown, images, downloadTimestamp) {
    const settings = await XFN.loadSettings({ multiFile: false });

    // ファイル名は、テキスト保存と同じテンプレートで作る(拡張子だけ zip)
    const zipName = XFN.generateFilename(settings.template, {
        displayName: tweetInfo.displayName || tweetInfo.username,
        account: tweetInfo.username,
        tweetId: tweetInfo.tweetId,
        postTimestamp: tweetInfo.timestamp,
        downloadTimestamp: downloadTimestamp,
        serial: 1
    }, 'zip', { multiFile: false, timeZone: settings.timeZone });

    // ZIPの中の最上位フォルダ名は、ZIPのファイル名(フォルダ部分と拡張子を除く)にそろえる
    const folder = zipName.split('/').pop().replace(/\.zip$/i, '') || 'article';

    let body = markdown;
    if (settings.appendSaveTime) {
        body = markdown.replace(/\s+$/, '') + '\n\n\n\n' + 'Saved: ' + XFN.formatDeviceAndUtc(downloadTimestamp) + '\n';
    }

    await ensureOffscreenDocument();
    const built = await sendToOffscreen({
        target: 'offscreen',
        action: 'buildZip',
        folder: folder,
        markdownName: 'article.md',
        markdown: body,
        images: Array.isArray(images) ? images : []
    });
    if (!built || !built.ok) {
        throw new Error(built && built.error ? built.error : 'Failed to build ZIP');
    }

    // 履歴(「済み」マーク)には、ZIPを作れたあと、ダウンロードの要求を出す時点で記録する(ZIPを作れなかったときは記録しない)
    recordHistory(tweetInfo);

    return new Promise((resolve) => {
        chrome.downloads.download({
            url: built.blobUrl,
            filename: zipName,
            saveAs: settings.saveAs
        }, (downloadId) => {
            if (chrome.runtime.lastError) {
                console.error(`Download failed for ${zipName}:`, chrome.runtime.lastError.message);
                resolve({ status: "failed", error: chrome.runtime.lastError.message });
                return;
            }
            downloadBlobIds.set(downloadId, true);
            // 一部の画像が取れなかったときは、成功扱いにしつつ、その数を伝える
            resolve({ status: "success", failedImages: built.failed ? built.failed.length : 0 });
        });
    });
}

// ダウンロードが終わったら、非表示ページを閉じる(次回また作る)
chrome.downloads.onChanged.addListener((delta) => {
    if (!downloadBlobIds.has(delta.id) || !delta.state) return;
    if (delta.state.current === 'complete' || delta.state.current === 'interrupted') {
        downloadBlobIds.delete(delta.id);
        if (downloadBlobIds.size === 0) {
            chrome.offscreen.closeDocument().catch(() => {});
        }
    }
});
