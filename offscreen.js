/*
 * X Post Copy Button - offscreen.js
 *
 * マークダウン保存で、画像を取得して ZIP にまとめ、ダウンロード用の Blob URL を作る。
 * service worker(background.js)からの依頼で動く。表示されない非表示ページ。
 *
 * ZIPは「無圧縮(STORE)」で作る。画像(JPEG/PNG)はもともと圧縮済みで、圧縮しても小さくならないため。
 * これにより、外部のライブラリを使わずに済む。
 *
 * 依頼: { target: 'offscreen', action: 'buildZip', folder, markdownName, markdown, images: [{ url, path }] }
 *   folder       : ZIPの中の最上位フォルダ名(解凍したとき、他のZIPと混ざらないようにする)
 *   images       : 取得する画像。path は folder の下の相対パス(マークダウンからの相対パスと同じ)
 * 応答: { ok, blobUrl, size, failed: [url, ...] }
 *   failed : 取得できなかった画像のURL(取得できなかった画像はZIPに入らない)
 */
(function (global) {
    'use strict';

    // ---- ZIP(無圧縮) ----

    const CRC_TABLE = (() => {
        const table = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            table[n] = c >>> 0;
        }
        return table;
    })();

    function crc32(bytes) {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    // ZIPの日時(DOS形式)。ZIPは1980年から2107年までしか表せない
    function dosDateTime(date) {
        const y = Math.min(2107, Math.max(1980, date.getFullYear()));
        const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
        const day = ((y - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
        return { time: time & 0xFFFF, date: day & 0xFFFF };
    }

    /**
     * entries: [{ name: 'dir/file.ext', data: Uint8Array }]  name は UTF-8 で書く
     * 返り値: ZIP全体の Uint8Array の配列(Blob にそのまま渡せる)
     */
    function buildZip(entries, now) {
        const encoder = new TextEncoder();
        const stamp = dosDateTime(now || new Date());
        const parts = [];
        const central = [];
        let offset = 0;

        for (const entry of entries) {
            const nameBytes = encoder.encode(entry.name);
            const data = entry.data;
            const crc = crc32(data);

            const local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034B50, true);
            local.setUint16(4, 20, true);          // 展開に必要なバージョン
            local.setUint16(6, 0x0800, true);      // ファイル名はUTF-8
            local.setUint16(8, 0, true);           // 無圧縮
            local.setUint16(10, stamp.time, true);
            local.setUint16(12, stamp.date, true);
            local.setUint32(14, crc, true);
            local.setUint32(18, data.length, true);
            local.setUint32(22, data.length, true);
            local.setUint16(26, nameBytes.length, true);
            local.setUint16(28, 0, true);
            parts.push(new Uint8Array(local.buffer), nameBytes, data);

            const cd = new DataView(new ArrayBuffer(46));
            cd.setUint32(0, 0x02014B50, true);
            cd.setUint16(4, 20, true);
            cd.setUint16(6, 20, true);
            cd.setUint16(8, 0x0800, true);
            cd.setUint16(10, 0, true);
            cd.setUint16(12, stamp.time, true);
            cd.setUint16(14, stamp.date, true);
            cd.setUint32(16, crc, true);
            cd.setUint32(20, data.length, true);
            cd.setUint32(24, data.length, true);
            cd.setUint16(28, nameBytes.length, true);
            cd.setUint32(42, offset, true);
            central.push(new Uint8Array(cd.buffer), nameBytes);

            offset += 30 + nameBytes.length + data.length;
        }

        let centralSize = 0;
        for (const p of central) centralSize += p.length;

        const end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054B50, true);
        end.setUint16(8, entries.length, true);
        end.setUint16(10, entries.length, true);
        end.setUint32(12, centralSize, true);
        end.setUint32(16, offset, true);

        return parts.concat(central, [new Uint8Array(end.buffer)]);
    }

    global.XZIP = { buildZip, crc32 };
    if (typeof module !== 'undefined' && module.exports) module.exports = global.XZIP;

    // ---- 拡張機能の中で動くときだけ、依頼を受け付ける ----
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.onMessage) return;

    const MAX_PARALLEL = 4;
    const BLOB_LIFETIME_MS = 10 * 60 * 1000;   // ダウンロードが始まるまで十分な時間(10分)、Blob URL を保持する

    // 取得してよいのは、Xの画像サーバーの画像だけ
    function isAllowedImageUrl(url) {
        try {
            const u = new URL(url);
            return u.protocol === 'https:' && u.hostname === 'pbs.twimg.com';
        } catch (e) {
            return false;
        }
    }

    // ZIP内のパスとして安全か(「..」・先頭の「/」・バックスラッシュ・「:」を含むものは拒否)
    function isSafeZipPath(path) {
        return path.length > 0 && !/^\//.test(path) && !/[\\:]/.test(path) && !/(^|\/)\.\.(\/|$)/.test(path);
    }

    async function fetchImage(url) {
        let lastError = null;
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                const res = await fetch(url, { credentials: 'omit' });
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return new Uint8Array(await res.arrayBuffer());
            } catch (e) {
                lastError = e;
            }
        }
        throw lastError;
    }

    async function buildPackage(request) {
        const encoder = new TextEncoder();
        const folder = String(request.folder || 'article').replace(/[\\/]+/g, '_');
        const images = Array.isArray(request.images) ? request.images : [];
        const failed = [];
        const results = new Array(images.length).fill(null);

        let next = 0;
        const worker = async () => {
            while (next < images.length) {
                const index = next++;
                const image = images[index];
                if (!image || !isAllowedImageUrl(image.url) || typeof image.path !== 'string' || !isSafeZipPath(image.path)) {
                    failed.push(image && image.url);
                    continue;
                }
                try {
                    results[index] = await fetchImage(image.url);
                } catch (e) {
                    console.warn('Failed to fetch image:', image.url, e);
                    failed.push(image.url);
                }
            }
        };
        await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, images.length) }, worker));

        const entries = [{ name: folder + '/' + (request.markdownName || 'article.md'), data: encoder.encode(String(request.markdown || '')) }];
        images.forEach((image, index) => {
            if (results[index]) entries.push({ name: folder + '/' + image.path, data: results[index] });
        });
        if (failed.length > 0) {
            const text = failed.join('\n') + '\n';
            entries.push({ name: folder + '/media/_failed.txt', data: encoder.encode(text) });
        }

        const blob = new Blob(buildZip(entries, new Date()), { type: 'application/zip' });
        const blobUrl = URL.createObjectURL(blob);
        setTimeout(() => URL.revokeObjectURL(blobUrl), BLOB_LIFETIME_MS);
        return { ok: true, blobUrl: blobUrl, size: blob.size, failed: failed };
    }

    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (!request || request.target !== 'offscreen' || request.action !== 'buildZip') return;
        buildPackage(request)
            .then(sendResponse)
            .catch((err) => sendResponse({ ok: false, error: String(err && err.message || err) }));
        return true;
    });
})(typeof self !== 'undefined' ? self : this);
