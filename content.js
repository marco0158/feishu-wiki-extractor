// ==/UserScript==

(function() {
    'use strict';

    const TABLE_ROOT_SELECTOR = 'table, [role="table"], [data-block-type="table"], [data-type="table"], [data-node-type="table"], [data-slate-type="table"]';

    // 解除复制限制的逻辑会影响编辑体验（尤其是粘贴/快捷键）。默认不自动启用，用户可在工具条手动开启。
    let copyBypassCleanup = null;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function() {
            setTimeout(createToolbar, 500);
        });
    } else {
        setTimeout(createToolbar, 500);
    }

    function isEditableElement(el) {
        if (!el) return false;
        try {
            if (el.isContentEditable) return true;
        } catch (e) {
            // ignore
        }
        const tag = (el.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
        try {
            if (el.closest && el.closest('input,textarea,select,[contenteditable="true"],[contenteditable="plaintext-only"],[role="textbox"]')) return true;
        } catch (e) {
            // ignore
        }
        return false;
    }

    function installCopyBypass() {
        const addStyle = () => {
            const existing = document.getElementById('feishu-copy-bypass-style');
            if (existing) return existing;

            const style = document.createElement('style');
            style.id = 'feishu-copy-bypass-style';
            style.innerHTML = `
                body * {
                    -webkit-user-select: auto !important;
                    -moz-user-select: auto !important;
                    -ms-user-select: auto !important;
                    user-select: auto !important;
                }
                body {
                    -webkit-user-select: auto !important;
                    -moz-user-select: auto !important;
                    -ms-user-select: auto !important;
                    user-select: auto !important;
                }
            `;
            (document.head || document.documentElement).appendChild(style);
            return style;
        };

        // 可能在 document-start 阶段没有 head
        if (document.head || document.documentElement) {
            addStyle();
        } else {
            setTimeout(addStyle, 50);
        }

        function isEditingNow(target) {
            const t = target && (target.nodeType === 1 ? target : (target.parentElement || null));
            return isEditableElement(t) || isEditableElement(document.activeElement);
        }

        // 在捕获阶段拦截限制性事件，避免页面脚本 preventDefault/stopPropagation 阻止复制
        const stop = (e) => {
            // 编辑场景（输入/粘贴等）不拦截，避免影响正常编辑
            if (isEditingNow(e && e.target)) return;
            e.stopImmediatePropagation();
            e.stopPropagation();
        };

        // 仅拦截与“复制/选择”相关事件，避免影响粘贴/剪切等编辑行为
        ['contextmenu', 'copy', 'selectstart'].forEach(type => {
            window.addEventListener(type, stop, true);
        });

        const onKeydown = (e) => {
            const key = (e.key || '').toLowerCase();
            if (isEditingNow(e && e.target)) return;
            // 仅拦截 Ctrl/Cmd + C/A（复制/全选）
            if ((e.ctrlKey || e.metaKey) && (key === 'c' || key === 'a')) {
                stop(e);
            }
        };
        window.addEventListener('keydown', onKeydown, true);

        return () => {
            try {
                ['contextmenu', 'copy', 'selectstart'].forEach(type => {
                    window.removeEventListener(type, stop, true);
                });
                window.removeEventListener('keydown', onKeydown, true);
            } catch (e) {
                // ignore
            }

            try {
                const styleEl = document.getElementById('feishu-copy-bypass-style');
                if (styleEl) styleEl.remove();
            } catch (e) {
                // ignore
            }
        };
    }

    function enableCopyBypass() {
        if (copyBypassCleanup) return;
        copyBypassCleanup = installCopyBypass();
        showMessage('🔓 已启用解锁（可点击关闭恢复编辑）');
    }

    function disableCopyBypass() {
        if (!copyBypassCleanup) return;
        try {
            copyBypassCleanup();
        } finally {
            copyBypassCleanup = null;
        }
        showMessage('🔒 已关闭解锁（编辑不受影响）');
    }

    function createToolbar() {
        const existing = document.getElementById('feishu-toolbar');
        if (existing) {
            existing.remove();
        }

        const toolbar = document.createElement('div');
        toolbar.id = 'feishu-toolbar';
        toolbar.style.cssText = `
            position: fixed;
            top: 80px;
            right: 20px;
            z-index: 999999;
            background: white;
            border: 1px solid #d9d9d9;
            border-radius: 6px;
            padding: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            width: 110px;
            opacity: 0;
            transition: opacity 0.3s ease-in-out;
        `;

        const buttonContainer = document.createElement('div');
        buttonContainer.style.cssText = 'display: flex; flex-direction: column; gap: 6px;';

        const unlockBtn = document.createElement('button');
        const updateUnlockBtnText = () => {
            unlockBtn.textContent = copyBypassCleanup ? '🔒 关闭' : '🔓 解锁';
            unlockBtn.style.background = copyBypassCleanup ? '#8c8c8c' : '#fa8c16';
        };
        unlockBtn.style.cssText = `
            padding: 6px 10px;
            border: none;
            border-radius: 4px;
            background: #fa8c16;
            color: white;
            cursor: pointer;
            font-size: 12px;
            font-weight: 500;
        `;
        updateUnlockBtnText();
        unlockBtn.onclick = () => {
            if (copyBypassCleanup) {
                disableCopyBypass();
            } else {
                enableCopyBypass();
            }
            updateUnlockBtnText();
        };
        buttonContainer.appendChild(unlockBtn);

        const copyBtn = document.createElement('button');
        copyBtn.textContent = '📋 复制';
        copyBtn.style.cssText = `
            padding: 6px 10px;
            border: none;
            border-radius: 4px;
            background: #1890ff;
            color: white;
            cursor: pointer;
            font-size: 12px;
            font-weight: 500;
        `;
        copyBtn.onclick = () => autoScrollAndExtract('copy');
        buttonContainer.appendChild(copyBtn);

        const exportBtn = document.createElement('button');
        exportBtn.textContent = '📄 导出TXT';
        exportBtn.style.cssText = `
            padding: 6px 10px;
            border: none;
            border-radius: 4px;
            background: #52c41a;
            color: white;
            cursor: pointer;
            font-size: 12px;
            font-weight: 500;
        `;
        exportBtn.onclick = () => autoScrollAndExtract('txt');
        buttonContainer.appendChild(exportBtn);

        const exportMarkdownBtn = document.createElement('button');
        exportMarkdownBtn.textContent = '📝 导出MD';
        exportMarkdownBtn.style.cssText = `
            padding: 6px 10px;
            border: none;
            border-radius: 4px;
            background: #722ed1;
            color: white;
            cursor: pointer;
            font-size: 12px;
            font-weight: 500;
        `;
        exportMarkdownBtn.onclick = () => autoScrollAndExtract('md');
        buttonContainer.appendChild(exportMarkdownBtn);

        toolbar.appendChild(buttonContainer);

        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = `
            position: absolute;
            top: 3px;
            right: 3px;
            width: 18px;
            height: 18px;
            border: none;
            border-radius: 50%;
            background: #f0f0f0;
            cursor: pointer;
            font-size: 12px;
            line-height: 1;
            padding: 0;
        `;
        closeBtn.onclick = function() {
            toolbar.style.display = 'none';
        };
        toolbar.appendChild(closeBtn);

        document.body.appendChild(toolbar);
        setTimeout(() => {
            toolbar.style.opacity = '1';
        }, 100);
    }

    // 简单的字符串哈希函数
    function hashCode(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return hash;
    }

    // 规范化文本：去除零宽字符/多余空白/块内换行，尽量消除“看起来一样但字符串不同”的重复
    function normalizeExtractedText(text) {
        if (!text) return '';
        return String(text)
            .replace(/[\u200B-\u200D\uFEFF]/g, '') // zero-width chars
            .replace(/\u00A0/g, ' ') // nbsp
            .replace(/\r\n?/g, '\n')
            .replace(/\n+/g, ' ') // block 内换行通常是渲染噪音
            .replace(/[ \t]+/g, ' ')
            .replace(/\s*([：:])\s*/g, '$1') // 统一冒号两侧空白
            .trim();
    }

    // 用于 PPT/Slides：保留换行（更接近原始排版/要点列表）
    function normalizeExtractedTextKeepLines(text) {
        if (!text) return '';
        return String(text)
            .replace(/[\u200B-\u200D\uFEFF]/g, '') // zero-width chars
            .replace(/\u00A0/g, ' ') // nbsp
            .replace(/\r\n?/g, '\n')
            .replace(/[ \t]+/g, ' ')
            .replace(/\n{3,}/g, '\n\n')
            .replace(/\s*([：:])\s*/g, '$1')
            .trim();
    }

    function normalizeKey(text) {
        return normalizeExtractedText(text).toLowerCase();
    }

    function clampHeadingLevel(level) {
        const n = Number(level);
        if (!Number.isFinite(n)) return 0;
        if (n < 1) return 0;
        if (n > 6) return 6;
        return Math.floor(n);
    }

    function parseHeadingLevelFromString(raw) {
        if (!raw) return 0;
        const str = String(raw).toLowerCase();
        let m = str.match(/heading\s*[-_ ]?\s*([1-6])/);
        if (m) return clampHeadingLevel(parseInt(m[1], 10));

        // common variants: h1/h2..., title/subtitle
        m = str.match(/(?:^|[^a-z0-9])h([1-6])(?:[^a-z0-9]|$)/);
        if (m) return clampHeadingLevel(parseInt(m[1], 10));

        if (str.includes('subtitle') || str.includes('sub-title') || str.includes('sub_title')) return 2;
        if (str.includes('title')) return 1;
        return 0;
    }

    // 尝试识别“标题/小标题”的层级，用于 Markdown 的 # / ## / ###
    function detectHeadingLevel(el, baseFontSize) {
        if (!el) return 0;

        const tagName = (el.tagName || '').toLowerCase();
        if (/^h[1-6]$/.test(tagName)) return clampHeadingLevel(parseInt(tagName[1], 10));

        try {
            const roleHeading = el.closest?.('[role="heading"],[aria-level]');
            if (roleHeading) {
                const ariaLevel = roleHeading.getAttribute('aria-level');
                const n = clampHeadingLevel(parseInt(ariaLevel, 10));
                if (n) return n;
            }
        } catch (e) {
            // ignore
        }

        // 先看类名/数据属性（比样式更稳）
        let cur = el;
        const docBody = el.ownerDocument && el.ownerDocument.body;
        for (let depth = 0; cur && depth < 6 && cur !== docBody; depth++) {
            const cls = (cur.className || '').toString();
            const id = (cur.id || '').toString();
            const attrs = [
                cur.getAttribute?.('data-block-type'),
                cur.getAttribute?.('data-type'),
                cur.getAttribute?.('data-node-type'),
                cur.getAttribute?.('data-docx-type'),
                cur.getAttribute?.('data-slate-type'),
                cur.getAttribute?.('data-testid'),
            ].filter(Boolean).join(' ');

            const lvl = parseHeadingLevelFromString([cls, id, attrs].filter(Boolean).join(' '));
            if (lvl) return lvl;
            cur = cur.parentElement;
        }

        // 兜底：根据字号（相对正文）推断标题层级
        try {
            const view = (el.ownerDocument && el.ownerDocument.defaultView) || window;
            const style = view.getComputedStyle(el);
            const fontSize = parseFloat(style.fontSize) || 0;
            const weightRaw = style.fontWeight;
            const fontWeight = weightRaw === 'bold' ? 700 : (parseInt(weightRaw, 10) || 0);

            const base = Number(baseFontSize) || 0;
            if (fontSize > 0 && base > 0) {
                const ratio = fontSize / base;
                if (ratio >= 1.65) return 1;
                if (ratio >= 1.45) return 2;
                if (ratio >= 1.25) return 3;
                if (ratio >= 1.15 && fontWeight >= 600) return 4;
            } else if (fontSize > 0) {
                if (fontSize >= 28) return 1;
                if (fontSize >= 24) return 2;
                if (fontSize >= 20) return 3;
                if (fontSize >= 18 && fontWeight >= 600) return 4;
            }
        } catch (e) {
            // ignore
        }

        return 0;
    }

    function isElementScrollable(el) {
        if (!el) return false;
        const ch = el.clientHeight || 0;
        const sh = el.scrollHeight || 0;
        if (ch < 200) return false;
        if (sh <= ch + 200) return false;

        // overflow hidden 的基本不可能是主滚动容器
        try {
            const view = (el.ownerDocument && el.ownerDocument.defaultView) || window;
            const style = view.getComputedStyle(el);
            if (style && style.overflowY === 'hidden') return false;
        } catch (e) {
            // ignore
        }

        return true;
    }

    function scoreScrollableElement(el) {
        if (!el) return -Infinity;
        const ch = el.clientHeight || 0;
        const sh = el.scrollHeight || 0;
        if (ch < 200) return -Infinity;
        const delta = sh - ch;
        if (delta < 200) return -Infinity;

        let score = delta;

        // Strongly prefer the known Feishu container if present
        if (el.classList && el.classList.contains('bear-web-x-container')) score += 1e9;

        // Prefer elements that are closer to full viewport height
        score += Math.min(ch, 1200) * 0.5;

        // Prefer wider containers (main content) over narrow side panels
        try {
            const rect = el.getBoundingClientRect();
            score += Math.min(rect.width || 0, 1400) * 0.2;
        } catch (e) {
            // ignore
        }

        return score;
    }

    function findScrollContainerInDocument(doc) {
        if (!doc) return null;

        const preferred = doc.querySelector('.bear-web-x-container');
        if (preferred) return preferred;

        // Common scroll container heuristics
        const maybeSelectors = [
            '[class*="scroll"]',
            '[data-testid*="scroll"]',
            '[data-test*="scroll"]',
            '[class*="container"]',
            'main',
            'article',
            'section'
        ];

        for (const sel of maybeSelectors) {
            const el = doc.querySelector(sel);
            if (el && isElementScrollable(el)) return el;
        }

        const root = doc.scrollingElement || doc.documentElement || doc.body;
        let best = isElementScrollable(root) ? root : null;
        let bestScore = scoreScrollableElement(best);

        const candidates = Array.from(doc.querySelectorAll('div, main, section, article, body')).slice(0, 2500);
        for (const el of candidates) {
            if (!isElementScrollable(el)) continue;
            const score = scoreScrollableElement(el);
            if (score > bestScore) {
                best = el;
                bestScore = score;
            }
        }

        return best || root || null;
    }

    function findScrollContainerDeep() {
        let best = findScrollContainerInDocument(document);
        let bestScore = scoreScrollableElement(best);

        const iframes = Array.from(document.querySelectorAll('iframe')).slice(0, 20);
        for (const frame of iframes) {
            try {
                const doc = frame.contentDocument;
                if (!doc) continue;

                const el = findScrollContainerInDocument(doc);
                const score = scoreScrollableElement(el);
                if (score > bestScore) {
                    best = el;
                    bestScore = score;
                }
            } catch (e) {
                // cross-origin frame; ignore
            }
        }

        return best || (document.scrollingElement || document.documentElement || document.body);
    }

    function findSlideCatalogueDeep() {
        const selector = '.slide-catalogue-container,[class*="slide-catalogue-container"]';
        const direct = document.querySelector(selector);
        if (direct) return direct;

        const iframes = Array.from(document.querySelectorAll('iframe')).slice(0, 20);
        for (const frame of iframes) {
            try {
                const doc = frame.contentDocument;
                if (!doc) continue;
                const el = doc.querySelector(selector);
                if (el) return el;
            } catch (e) {
                // cross-origin frame; ignore
            }
        }

        return null;
    }

    function guessPageTitle() {
        let title = '';
        try {
            const og = document.querySelector('meta[property="og:title"]');
            if (og && og.content) title = String(og.content || '');
        } catch (e) {
            // ignore
        }
        if (!title) title = String(document.title || '');
        title = title.replace(/\s+/g, ' ').trim();
        title = title.replace(/\s*[-–—]\s*(飞书|Feishu|Lark).*$/i, '').trim();
        return title;
    }

    function extractSlidePageBlocks(catalogue) {
        const blocks = [];
        if (!catalogue) return blocks;

        const rectBase = catalogue.getBoundingClientRect();
        const pageBlocks = Array.from(catalogue.querySelectorAll('.slide-page-block,[class*="slide-page-block"]'));
        for (const el of pageBlocks) {
            try {
                const raw = normalizeExtractedTextKeepLines(el.innerText || el.textContent || '');
                if (!raw) continue;
                if (raw.length < 5) continue;

                const rect = el.getBoundingClientRect();
                if (!rect || rect.width < 5 || rect.height < 5) continue;

                const absoluteTop = rect.top - rectBase.top + catalogue.scrollTop;
                const key = normalizeKey(raw);
                const centerX = rect.left - rectBase.left + (rect.width / 2);

                blocks.push({
                    text: raw,
                    type: 'slide',
                    headingLevel: 0,
                    position: absoluteTop,
                    key: key,
                    hash: hashCode(key),
                    centerX: centerX,
                    rectWidth: rect.width,
                    className: el.className
                });
            } catch (e) {
                // ignore
            }
        }

        return blocks;
    }

    function formatSlides(slideBlocks, mode) {
        const title = guessPageTitle();
        const out = [];

        if (title && (mode === 'md' || mode === 'copy')) {
            out.push('# ' + title);
            out.push('');
        } else if (title) {
            out.push(title);
            out.push('');
        }

        const blocks = Array.from(slideBlocks || []);
        blocks.sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));

        const seen = new Set();
        const uniq = [];
        for (const b of blocks) {
            const k = b.key || normalizeKey(b.text);
            if (!k || seen.has(k)) continue;
            seen.add(k);
            uniq.push(b);
        }

        uniq.forEach((b, idx) => {
            const lines = String(b.text || '')
                .split('\n')
                .map(s => s.trim())
                .filter(Boolean);

            const first = lines[0] || '';
            const rest = lines.slice(1);

            if (mode === 'md' || mode === 'copy') {
                out.push('## Slide ' + (idx + 1) + (first ? (': ' + first) : ''));
                out.push('');
                for (const line of rest) out.push(line);
                out.push('');
                return;
            }

            out.push('【Slide ' + (idx + 1) + '】' + (first ? (' ' + first) : ''));
            for (const line of rest) out.push(line);
            out.push('');
        });

        return out.join('\n').replace(/\n{4,}/g, '\n\n\n').trim();
    }

    async function autoExtractSlides(mode, progressUI) {
        const catalogue = findSlideCatalogueDeep();
        if (!catalogue) return null;

        const pageBlocks = catalogue.querySelectorAll('.slide-page-block,[class*="slide-page-block"]');
        if (!pageBlocks || pageBlocks.length === 0) return null;

        updateProgress(progressUI, '🖼️ 检测到 Slides 页面，正在提取...', 0);

        catalogue.scrollTop = 0;
        await sleep(600);

        const allBlocks = [];
        const scrollStep = 600;
        const maxAttempts = 200;

        let attempts = 0;
        let lastScrollTop = -1;
        while (attempts < maxAttempts) {
            allBlocks.push(...extractSlidePageBlocks(catalogue));

            const maxScrollHeight = catalogue.scrollHeight || 1;
            const cur = catalogue.scrollTop || 0;
            const progress = Math.min(95, (cur / maxScrollHeight) * 100);
            updateProgress(progressUI, `🖼️ 提取中... (已采集 ${allBlocks.length} 个 Slide 块)`, progress);

            if (catalogue.scrollTop + catalogue.clientHeight >= catalogue.scrollHeight - 10) {
                break;
            }

            const next = Math.min(catalogue.scrollTop + scrollStep, catalogue.scrollHeight);
            catalogue.scrollTop = next;
            await sleep(650);

            if (catalogue.scrollTop === lastScrollTop) {
                break;
            }
            lastScrollTop = catalogue.scrollTop;
            attempts++;
        }

        catalogue.scrollTop = 0;
        await sleep(200);

        updateProgress(progressUI, '📝 正在拼接 Slides 内容...', 98);
        return formatSlides(allBlocks, mode);
    }

    function weightedMedianCenterX(blocks) {
        const items = [];
        for (const block of blocks) {
            const x = Number(block.centerX);
            if (!Number.isFinite(x)) continue;
            const textLen = (block.text || '').length;
            const w = Math.min(Math.max(textLen, 5), 200);
            items.push({ x, w });
        }

        if (items.length === 0) return null;
        items.sort((a, b) => a.x - b.x);

        let total = 0;
        for (const it of items) total += it.w;
        if (total <= 0) return null;

        let acc = 0;
        for (const it of items) {
            acc += it.w;
            if (acc >= total / 2) return it.x;
        }
        return items[items.length - 1].x;
    }

    function sanitizeTableCellText(text) {
        return String(text || '')
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            .replace(/\u00A0/g, ' ')
            .replace(/\r\n?/g, '\n')
            .split('\n')
            .map(s => s.trim())
            .filter(Boolean)
            .join('\n')
            .trim();
    }

    function escapeMdTableCell(text) {
        const t = sanitizeTableCellText(text).replace(/\n+/g, '<br>');
        return t
            .replace(/\\/g, '\\\\')
            .replace(/\|/g, '\\|')
            .replace(/`/g, '\\`')
            .trim();
    }

    function escapeHtml(text) {
        return String(text || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escapeHtmlWithBr(text) {
        const t = sanitizeTableCellText(text);
        if (!t) return '';
        return t.split('\n').map(escapeHtml).join('<br/>');
    }

    function padTableGrid(grid) {
        let maxCols = 0;
        for (const row of grid) maxCols = Math.max(maxCols, row.length);
        return grid.map(row => {
            const r = row.slice();
            while (r.length < maxCols) r.push('');
            return r;
        });
    }

    function tableGridToMarkdown(grid, hasHeader) {
        if (!grid || grid.length === 0) return '';

        const padded = padTableGrid(grid);
        const cols = padded[0].length;
        if (cols === 0) return '';

        const lines = [];
        const useFirstRowAsHeader = !!hasHeader || padded.length <= 1;
        const headerRow = useFirstRowAsHeader ? padded[0] : new Array(cols).fill('');

        lines.push('| ' + headerRow.map(escapeMdTableCell).join(' | ') + ' |');
        lines.push('| ' + new Array(cols).fill('---').join(' | ') + ' |');

        const start = useFirstRowAsHeader ? 1 : 0;
        for (let i = start; i < padded.length; i++) {
            const row = padded[i].map(escapeMdTableCell);
            while (row.length < cols) row.push('');
            lines.push('| ' + row.join(' | ') + ' |');
        }

        return lines.join('\n');
    }

    function tableGridToTSV(grid) {
        if (!grid || grid.length === 0) return '';
        return grid
            .map(row => row.map(cell => sanitizeTableCellText(cell).replace(/\n+/g, ' ')).join('\t'))
            .join('\n');
    }

    function tableGridToHTML(grid, hasHeader) {
        if (!grid || grid.length === 0) return '';

        const padded = padTableGrid(grid);
        const tag = hasHeader ? 'th' : 'td';
        const headRow = padded[0] || [];
        const bodyRows = padded.slice(1);

        let html = '<table border=\"1\" style=\"border-collapse:collapse;\">';
        if (headRow.length > 0) {
            html += '<thead><tr>' + headRow.map(cell => `<${tag} style=\"padding:4px 8px;\">${escapeHtmlWithBr(cell)}</${tag}>`).join('') + '</tr></thead>';
        }
        if (bodyRows.length > 0) {
            html += '<tbody>';
            for (const row of bodyRows) {
                html += '<tr>' + row.map(cell => `<td style=\"padding:4px 8px;\">${escapeHtmlWithBr(cell)}</td>`).join('') + '</tr>';
            }
            html += '</tbody>';
        }
        html += '</table>';
        return html;
    }

    function nativeTableToHTML(tableEl) {
        if (!tableEl) return { html: '', hasSpans: false };

        const rowEls = Array.from(tableEl.querySelectorAll('tr'));
        if (rowEls.length === 0) return { html: '', hasSpans: false };

        let hasSpans = false;
        let html = '<table border=\"1\" style=\"border-collapse:collapse;\">';
        for (const tr of rowEls) {
            const cellEls = Array.from(tr.querySelectorAll('th,td'));
            if (cellEls.length === 0) continue;
            html += '<tr>';
            for (const cellEl of cellEls) {
                const tag = ((cellEl.tagName || '').toLowerCase() === 'th') ? 'th' : 'td';
                const colspan = Math.max(1, parseInt(cellEl.getAttribute('colspan') || '1', 10) || 1);
                const rowspan = Math.max(1, parseInt(cellEl.getAttribute('rowspan') || '1', 10) || 1);
                if (colspan > 1 || rowspan > 1) hasSpans = true;

                const attrs = (colspan > 1 ? ` colspan=\"${colspan}\"` : '') + (rowspan > 1 ? ` rowspan=\"${rowspan}\"` : '');
                html += `<${tag}${attrs} style=\"padding:4px 8px;\">${escapeHtmlWithBr(cellEl.innerText || cellEl.textContent || '')}</${tag}>`;
            }
            html += '</tr>';
        }
        html += '</table>';

        return { html, hasSpans };
    }

    function extractNativeTableGrid(tableEl) {
        const rowEls = Array.from(tableEl.querySelectorAll('tr'));
        if (rowEls.length === 0) return null;

        const rows = rowEls.map(tr => {
            const cellEls = Array.from(tr.querySelectorAll('th,td'));
            return cellEls.map(cellEl => {
                const text = sanitizeTableCellText(cellEl.innerText || cellEl.textContent || '');
                const colspan = Math.max(1, parseInt(cellEl.getAttribute('colspan') || '1', 10) || 1);
                const rowspan = Math.max(1, parseInt(cellEl.getAttribute('rowspan') || '1', 10) || 1);
                const isHeader = (cellEl.tagName || '').toLowerCase() === 'th';
                return { text, colspan, rowspan, isHeader };
            });
        });

        const grid = [];
        const spanMap = [];
        for (const rowCells of rows) {
            const row = [];
            let col = 0;

            while (spanMap[col] && spanMap[col].remaining > 0) {
                row[col] = '';
                spanMap[col].remaining--;
                col++;
            }

            for (const cell of rowCells) {
                while (spanMap[col] && spanMap[col].remaining > 0) {
                    row[col] = '';
                    spanMap[col].remaining--;
                    col++;
                }

                row[col] = cell.text;
                if (cell.rowspan > 1) {
                    spanMap[col] = { remaining: cell.rowspan - 1 };
                }

                for (let i = 1; i < cell.colspan; i++) {
                    row[col + i] = '';
                    if (cell.rowspan > 1) {
                        spanMap[col + i] = { remaining: cell.rowspan - 1 };
                    }
                }

                col += cell.colspan;
            }

            grid.push(row);
        }

        const hasHeader = tableEl.querySelector('thead') !== null || rows[0].some(c => c.isHeader);
        return { grid: padTableGrid(grid), hasHeader };
    }

    function extractAriaTableGrid(tableRoot) {
        const rowEls = Array.from(tableRoot.querySelectorAll('[role=\"row\"]'));
        if (rowEls.length === 0) return null;

        const grid = rowEls
            .map(rowEl => Array.from(rowEl.querySelectorAll('[role=\"columnheader\"],[role=\"rowheader\"],[role=\"cell\"]'))
                .map(cellEl => sanitizeTableCellText(cellEl.innerText || cellEl.textContent || '')))
            .filter(row => row.length > 0);

        if (grid.length === 0) return null;

        const firstRow = rowEls[0];
        const hasHeader = !!firstRow.querySelector('[role=\"columnheader\"],[role=\"rowheader\"]');
        return { grid: padTableGrid(grid), hasHeader };
    }

    function extractGeometryTableGrid(tableRoot) {
        const cellEls = Array.from(tableRoot.querySelectorAll('td, th, [role=\"cell\"], [role=\"columnheader\"], [role=\"rowheader\"]'));
        if (cellEls.length === 0) return null;

        const cells = [];
        const heights = [];
        for (const cellEl of cellEls) {
            const text = sanitizeTableCellText(cellEl.innerText || cellEl.textContent || '');
            if (!text) continue;

            const rect = cellEl.getBoundingClientRect();
            if (!rect || rect.width < 2 || rect.height < 2) continue;

            const role = (cellEl.getAttribute && cellEl.getAttribute('role')) || '';
            const isHeader = (cellEl.tagName || '').toLowerCase() === 'th' || role === 'columnheader' || role === 'rowheader';

            cells.push({ text, top: rect.top, left: rect.left, isHeader });
            heights.push(rect.height);
        }

        if (cells.length === 0) return null;

        heights.sort((a, b) => a - b);
        const medianH = heights.length ? heights[Math.floor(heights.length / 2)] : 16;
        const rowThreshold = Math.max(8, medianH * 0.6);

        cells.sort((a, b) => (a.top - b.top) || (a.left - b.left));

        const rows = [];
        for (const cell of cells) {
            let row = rows.length ? rows[rows.length - 1] : null;
            if (!row || Math.abs(cell.top - row.top) > rowThreshold) {
                row = { top: cell.top, cells: [], count: 0 };
                rows.push(row);
            }
            row.cells.push(cell);
            row.count++;
            row.top = (row.top * (row.count - 1) + cell.top) / row.count;
        }

        const grid = rows.map(r => {
            r.cells.sort((a, b) => a.left - b.left);
            return r.cells.map(c => c.text);
        });

        const hasHeader = rows.length > 0 && rows[0].cells.some(c => c.isHeader);
        return { grid: padTableGrid(grid), hasHeader };
    }

    function extractTableGrid(tableRoot) {
        try {
            const tag = (tableRoot.tagName || '').toLowerCase();
            if (tag === 'table') {
                return extractNativeTableGrid(tableRoot);
            }

            const aria = extractAriaTableGrid(tableRoot);
            if (aria && aria.grid && aria.grid.length) return aria;

            const geo = extractGeometryTableGrid(tableRoot);
            if (geo && geo.grid && geo.grid.length) return geo;
        } catch (e) {
            // ignore
        }
        return null;
    }

    // 提取当前可见区域的内容块
    function extractVisibleContent(container) {
        const contentBlocks = [];

        if (!container) {
            console.error('未找到滚动容器');
            return contentBlocks;
        }

        const view = (container.ownerDocument && container.ownerDocument.defaultView) || window;

        const viewportTop = container.scrollTop;
        const viewportBottom = viewportTop + container.clientHeight;
        const buffer = 1000; // 扩大捕获范围
        const baseFontSize = parseFloat(view.getComputedStyle(container).fontSize) || 0;
        const containerRect = container.getBoundingClientRect();

        // 优先提取表格（避免 td/th 等被当作普通文本导致表格结构丢失）
        try {
            const tableRoots = Array.from(container.querySelectorAll(TABLE_ROOT_SELECTOR));
            tableRoots.forEach(tableRoot => {
                try {
                    // 跳过嵌套表格（只取最外层）
                    if (tableRoot.parentElement && tableRoot.parentElement.closest(TABLE_ROOT_SELECTOR)) return;

                    const rect = tableRoot.getBoundingClientRect();
                    if (!rect || rect.width < 10 || rect.height < 10) return;

                    const absoluteTop = rect.top - containerRect.top + container.scrollTop;
                    if (absoluteTop < viewportTop - buffer || absoluteTop > viewportBottom + buffer) return;

                    const tableInfo = extractTableGrid(tableRoot);
                    if (!tableInfo || !tableInfo.grid || tableInfo.grid.length === 0) return;

                    const md = tableGridToMarkdown(tableInfo.grid, tableInfo.hasHeader);
                    let mdExport = md;
                    const tsv = tableGridToTSV(tableInfo.grid);
                    let html = tableGridToHTML(tableInfo.grid, tableInfo.hasHeader);

                    // 原生 <table> 可能包含合并单元格（rowspan/colspan），Markdown 表格无法表达：md 导出时嵌入 HTML 以保真
                    try {
                        const tag = (tableRoot.tagName || '').toLowerCase();
                        if (tag === 'table') {
                            const native = nativeTableToHTML(tableRoot);
                            if (native && native.html) {
                                html = native.html;
                                if (native.hasSpans) mdExport = native.html;
                            }
                        }
                    } catch (e) {
                        // ignore
                    }
                    if (!md) return;

                    const key = normalizeKey(md);
                    const centerX = rect.left - containerRect.left + (rect.width / 2);

                    contentBlocks.push({
                        text: md,
                        type: 'table',
                        headingLevel: 0,
                        position: absoluteTop,
                        key: key,
                        hash: hashCode(key),
                        centerX: centerX,
                        rectWidth: rect.width,
                        table: {
                            grid: tableInfo.grid,
                            hasHeader: tableInfo.hasHeader,
                            md: md,
                            mdExport: mdExport,
                            tsv: tsv,
                            html: html
                        }
                    });
                } catch (e) {
                    // ignore
                }
            });
        } catch (e) {
            // ignore
        }

        // 查找飞书实际使用的文本元素
        // 基于Playwright分析：主要是 <span> 元素，父元素通常是 ace-line
        const textElements = container.querySelectorAll('span, p, h1, h2, h3, h4, h5, h6, li, td, th, div[class*="text"]');

        textElements.forEach(el => {
            try {
                // 避免同时抓取块级元素和其内部 span 导致的“父子重复”
                if (el.tagName && el.tagName.toLowerCase() === 'span' &&
                    el.closest('p, li, h1, h2, h3, h4, h5, h6, td, th')) {
                    return;
                }

                // 表格内容交由表格块统一处理，避免拆分导致重复/样式丢失
                if (el.closest(TABLE_ROOT_SELECTOR)) {
                    return;
                }

                const text = normalizeExtractedText(el.textContent || '');

                // 过滤条件：
                // 1. 文本长度 > 3
                // 2. 不是脚本或样式内容
                // 3. 元素没有子元素（叶子节点）或子元素很少
                if (text.length > 3 &&
                    !el.closest('script, style, noscript') &&
                    el.children.length <= 2) {

                    // 获取元素的绝对位置（相对容器内容坐标）
                    const rect = el.getBoundingClientRect();
                    const absoluteTop = rect.top - containerRect.top + container.scrollTop;
                    const centerX = rect.left - containerRect.left + (rect.width / 2);

                    // 判断是否在可视范围内（含缓冲区）
                    if (absoluteTop >= viewportTop - buffer &&
                        absoluteTop <= viewportBottom + buffer) {

                        const tagName = el.tagName.toLowerCase();
                        const key = normalizeKey(text);
                        let headingLevel = detectHeadingLevel(el, baseFontSize);
                        if (!headingLevel && tagName !== 'span') {
                            // 有些标题样式落在子节点（例如 span）上，父节点字号不变
                            const probe = el.querySelector?.('[role="heading"],[aria-level],[data-block-type],[data-type],[data-node-type],span,[class*="heading"],[class*="title"]');
                            if (probe && probe !== el) {
                                headingLevel = detectHeadingLevel(probe, baseFontSize);
                            }
                        }

                        contentBlocks.push({
                            text: text,
                            type: tagName,
                            headingLevel: headingLevel,
                            position: absoluteTop,
                            key: key,
                            hash: hashCode(key),
                            centerX: centerX,
                            rectWidth: rect.width,
                            className: el.className
                        });
                    }
                }
            } catch (e) {
                // 忽略错误，继续处理下一个元素
            }
        });

        console.log(`提取到 ${contentBlocks.length} 个内容块，滚动位置: ${viewportTop}`);
        return contentBlocks;
    }

    // 自动滚动并分段提取
    async function autoScrollAndExtract(mode) {
        const progressUI = createProgressUI();
        document.body.appendChild(progressUI);

        try {
            // Slides/PPT-like pages：单页渲染较多，优先走专用提取逻辑
            const slideContent = await autoExtractSlides(mode, progressUI);
            if (slideContent && slideContent.length > 0) {
                updateProgress(progressUI, '✅ Slides 提取完成!', 100);
                await sleep(300);
                progressUI.remove();

                if (mode === 'copy') {
                    copyToClipboard(slideContent);
                } else {
                    exportContent(slideContent, mode);
                }
                return;
            }

            const container = findScrollContainerDeep();
            const containerDocUrl = (() => {
                try { return container && container.ownerDocument && container.ownerDocument.location && container.ownerDocument.location.href; } catch (e) { return ''; }
            })();
            console.log('开始自动滚动提取，容器:', container?.className, 'tag=', container?.tagName, 'doc=', containerDocUrl);
            updateProgress(progressUI, '🔄 正在自动滚动提取内容...', 0);

            // 回到顶部
            container.scrollTop = 0;
            await sleep(800);

            const allBlocks = [];
            const scrollStep = 500; // 每次滚动500px，确保有重叠
            const maxScrollHeight = container.scrollHeight;
            let currentScroll = 0;
            let attempts = 0;
            const maxAttempts = 100;

            while (currentScroll < maxScrollHeight && attempts < maxAttempts) {
                // 提取当前可见内容
                const blocks = extractVisibleContent(container);
                allBlocks.push(...blocks);

                // 更新进度
                const progress = Math.min(95, (currentScroll / maxScrollHeight) * 100);
                updateProgress(progressUI, `🔄 提取中... (已采集 ${allBlocks.length} 个内容块)`, progress);

                // 滚动
                currentScroll += scrollStep;
                container.scrollTop = currentScroll;
                await sleep(700); // 等待内容加载

                attempts++;

                // 如果到达底部
                if (container.scrollTop + container.clientHeight >= container.scrollHeight - 10) {
                    console.log('已到达底部');
                    break;
                }
            }

            console.log(`滚动完成，共采集 ${allBlocks.length} 个内容块`);

            // 回到顶部
            container.scrollTop = 0;
            await sleep(300);

            updateProgress(progressUI, '📝 正在处理和拼接内容...', 98);

            // 去重和拼接
            let finalContent = '';
            let finalHtml = '';
            if (mode === 'copy') {
                const res = deduplicateAndMergeForCopy(allBlocks);
                finalContent = res.text;
                finalHtml = res.html;
            } else {
                finalContent = deduplicateAndMerge(allBlocks, mode);
            }

            updateProgress(progressUI, '✅ 提取完成!', 100);
            console.log(`最终内容长度: ${finalContent.length} 字符`);

            await sleep(500);
            progressUI.remove();

            // 执行操作
            if (mode === 'copy') {
                copyToClipboardRich(finalContent, finalHtml);
            } else {
                exportContent(finalContent, mode);
            }

        } catch (error) {
            console.error('提取失败:', error);
            progressUI.remove();
            showMessage('❌ 提取失败: ' + error.message);
        }
    }

    // 计算两个字符串的相似度（Levenshtein 距离简化版）
    function textSimilarity(str1, str2) {
        if (str1 === str2) return 1.0;

        const longer = str1.length > str2.length ? str1 : str2;
        const shorter = str1.length > str2.length ? str2 : str1;

        if (longer.length === 0) return 1.0;

        // 简单的包含检测
        if (longer.includes(shorter) || shorter.includes(longer)) {
            return shorter.length / longer.length;
        }

        return 0;
    }

    // 去重和拼接
    function deduplicateAndMerge(blocks, mode, options) {
        console.log('开始去重拼接，原始块数:', blocks.length);

        if (blocks.length === 0) {
            return '';
        }

        // 按位置排序
        blocks.sort((a, b) => a.position - b.position);

        // 第一步：过滤明显的噪音
        let filtered = blocks.filter(block => {
            const text = block.text.trim();
            // 过滤太短的文本
            if (text.length < 5) return false;
            // 过滤纯空白
            if (!text || /^[\s\n\r\t]+$/.test(text)) return false;
            // 过滤纯符号
            if (/^[^\w\u4e00-\u9fa5]+$/.test(text)) return false;
            return true;
        });

        console.log(`噪音过滤后: ${blocks.length} -> ${filtered.length}`);

        // 1.5：主内容列过滤（去掉目录/侧边栏等非正文区域，避免“标题集中、正文乱序”）
        try {
            const container = findScrollContainerDeep();
            const containerWidth = container ? container.clientWidth : 0;
            if (containerWidth >= 800 && filtered.length >= 80) {
                const medianX = weightedMedianCenterX(filtered);
                if (medianX !== null) {
                    const tolerance = Math.max(180, containerWidth * 0.28);
                    const before = filtered.length;
                    filtered = filtered.filter(b => {
                        const x = Number(b.centerX);
                        if (!Number.isFinite(x)) return true;
                        return Math.abs(x - medianX) <= tolerance;
                    });
                    console.log(`主列过滤后: ${before} -> ${filtered.length} (center≈${Math.round(medianX)}, tol=${Math.round(tolerance)})`);
                }
            }
        } catch (e) {
            // ignore
        }

        // 第二步：激进的文本去重
        const uniqueBlocks = [];
        const keyToIndex = new Map();
        const hashToIndex = new Map();

        function mergeHeadingLevel(a, b) {
            const aa = clampHeadingLevel(a);
            const bb = clampHeadingLevel(b);
            if (!aa) return bb;
            if (!bb) return aa;
            return Math.min(aa, bb);
        }

        function blockScore(block) {
            const type = (block.type || '').toLowerCase();
            const headingLevel = clampHeadingLevel(block.headingLevel) || (/^h[1-6]$/.test(type) ? parseInt(type[1], 10) : 0);
            if (headingLevel) return 1000 + (7 - headingLevel);
            if (type === 'li') return 500;
            if (type === 'table' || block.table) return 450;
            if (type === 'td' || type === 'th') return 400;
            return 100;
        }

        function mergeBlock(existing, incoming) {
            if (!existing || !incoming) return;
            const existingScore = blockScore(existing);
            const incomingScore = blockScore(incoming);
            existing.headingLevel = mergeHeadingLevel(existing.headingLevel, incoming.headingLevel);

            const existingType = (existing.type || '').toLowerCase();
            const incomingType = (incoming.type || '').toLowerCase();

            // Prefer the block that carries richer structure (heading/list/table) when texts collide.
            // If scores tie, prefer non-`span` and wider blocks (usually正文，而不是目录/侧边栏的短链接).
            const preferIncoming =
                incomingScore > existingScore ||
                (incomingScore === existingScore && existingType === 'span' && incomingType !== 'span') ||
                (incomingScore === existingScore && Number(incoming.rectWidth) > Number(existing.rectWidth) + 20);

            if (preferIncoming) {
                existing.type = incoming.type;
                if (Number.isFinite(incoming.position)) existing.position = incoming.position;
                if (Number.isFinite(incoming.centerX)) existing.centerX = incoming.centerX;
                if (Number.isFinite(incoming.rectWidth)) existing.rectWidth = incoming.rectWidth;
            } else if (incomingScore > existingScore) {
                existing.type = incoming.type;
            }
        }

        filtered.forEach((block) => {
            const text = block.text.trim();
            const key = block.key || normalizeKey(text);
            const hash = block.hash || hashCode(key);

            block.key = key;
            block.hash = hash;

            let existingIndex = hashToIndex.get(hash);
            if (existingIndex === undefined) existingIndex = keyToIndex.get(key);

            if (existingIndex !== undefined) {
                mergeBlock(uniqueBlocks[existingIndex], block);
                keyToIndex.set(key, existingIndex);
                hashToIndex.set(hash, existingIndex);
                return;
            }

            // 检查与已有文本的相似度（防止微小差异的重复）
            let dupIndex;
            for (const [existingKey, idx] of keyToIndex.entries()) {
                const similarity = textSimilarity(key, existingKey);
                // 如果相似度 > 0.9，认为是重复
                if (similarity > 0.9) {
                    dupIndex = idx;
                    console.log(`跳过高相似度文本: ${text.substring(0, 40)}...`);
                    break;
                }
            }

            if (dupIndex !== undefined) {
                mergeBlock(uniqueBlocks[dupIndex], block);
                keyToIndex.set(key, dupIndex);
                hashToIndex.set(hash, dupIndex);
                return;
            }

            uniqueBlocks.push(block);
            const idx = uniqueBlocks.length - 1;
            keyToIndex.set(key, idx);
            hashToIndex.set(hash, idx);
        });

        console.log(`相似度去重后: ${filtered.length} -> ${uniqueBlocks.length}`);
        uniqueBlocks.sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));

        // 2.5：包含关系去重（典型场景：同一段落同时抓到了“整段文本”和“加粗/链接等拆分 span”）
        function isStructuralBlock(block) {
            const type = (block.type || '').toLowerCase();
            const headingLevel = clampHeadingLevel(block.headingLevel) || (/^h[1-6]$/.test(type) ? parseInt(type[1], 10) : 0);
            if (headingLevel) return true;
            if (type === 'li') return true;
            if (type === 'table' || block.table) return true;
            if (type === 'td' || type === 'th') return true;
            return false;
        }

        function dropContainedNearDuplicates(sortedBlocks) {
            const windowPx = 1200;
            const minLen = 4;
            const minExtra = 15;
            const minXOverlap = 0.35;
            const fuzzyMinLen = 24;
            const fuzzyThreshold = 0.88;

            function simKey(str) {
                return String(str || '').replace(/\s+/g, '');
            }

            function getBigramSignature(block) {
                if (block._bigramSig) return block._bigramSig;
                const s = simKey(block.key || '');
                if (s.length < 2) {
                    block._bigramSig = { map: null, total: 0, str: s };
                    return block._bigramSig;
                }

                const map = new Map();
                for (let i = 0; i < s.length - 1; i++) {
                    const bg = s[i] + s[i + 1];
                    map.set(bg, (map.get(bg) || 0) + 1);
                }
                block._bigramSig = { map, total: s.length - 1, str: s };
                return block._bigramSig;
            }

            function bigramDice(aBlock, bBlock) {
                const aSig = getBigramSignature(aBlock);
                const bSig = getBigramSignature(bBlock);
                if (!aSig.map || !bSig.map) return 0;
                if (aSig.str === bSig.str) return 1;

                // iterate smaller map for speed
                const [small, large] = aSig.map.size <= bSig.map.size ? [aSig, bSig] : [bSig, aSig];
                let intersect = 0;
                for (const [bg, count] of small.map.entries()) {
                    const otherCount = large.map.get(bg) || 0;
                    if (otherCount) intersect += Math.min(count, otherCount);
                }
                const denom = aSig.total + bSig.total;
                if (denom <= 0) return 0;
                return (2 * intersect) / denom;
            }

            const kept = [];
            const active = []; // indices in kept

            for (const block of sortedBlocks) {
                const position = Number(block.position) || 0;

                while (active.length > 0) {
                    const first = kept[active[0]];
                    const firstPos = Number(first?.position) || 0;
                    if (position - firstPos <= windowPx) break;
                    active.shift();
                }

                const key = block.key || normalizeKey(block.text);
                block.key = key;
                const len = key.length;

                const droppable = !isStructuralBlock(block);
                let drop = false;

                for (const idx of active) {
                    const other = kept[idx];
                    if (!other || other._dropped) continue;

                    const otherKey = other.key || normalizeKey(other.text);
                    other.key = otherKey;

                    // 不同列/不同区域的内容不做包含去重（避免把侧边栏/目录误删）
                    const blockCX = Number(block.centerX);
                    const otherCX = Number(other.centerX);
                    const blockW = Number(block.rectWidth);
                    const otherW = Number(other.rectWidth);

                    if (Number.isFinite(blockCX) && Number.isFinite(otherCX) && Number.isFinite(blockW) && Number.isFinite(otherW) && blockW > 0 && otherW > 0) {
                        const bLeft = blockCX - blockW / 2;
                        const bRight = blockCX + blockW / 2;
                        const oLeft = otherCX - otherW / 2;
                        const oRight = otherCX + otherW / 2;
                        const overlap = Math.max(0, Math.min(bRight, oRight) - Math.max(bLeft, oLeft));
                        const smaller = Math.min(blockW, otherW);
                        const overlapRatio = smaller > 0 ? (overlap / smaller) : 0;
                        if (overlapRatio < minXOverlap) continue;
                    } else if (Number.isFinite(blockCX) && Number.isFinite(otherCX)) {
                        const dx = Math.abs(blockCX - otherCX);
                        if (dx > 280) continue;
                    }

                    // other contains current => drop current
                    if (droppable &&
                        len >= minLen &&
                        otherKey.length >= len + minExtra &&
                        otherKey.includes(key)) {
                        drop = true;
                        break;
                    }

                    // current contains other => drop other
                    const otherDroppable = !isStructuralBlock(other);
                    if (otherDroppable &&
                        otherKey.length >= minLen &&
                        key.length >= otherKey.length + minExtra &&
                        key.includes(otherKey)) {
                        other._dropped = true;
                    }

                    // Fuzzy near-duplicate: same area, high bigram overlap -> keep the longer one
                    if (!drop &&
                        droppable &&
                        otherDroppable &&
                        len >= fuzzyMinLen &&
                        otherKey.length >= fuzzyMinLen) {
                        const aKey = key;
                        const bKey = otherKey;
                        const lenDiff = Math.abs(aKey.length - bKey.length);
                        const threshold = lenDiff >= 20 ? fuzzyThreshold : 0.94;
                        const dice = bigramDice(block, other);
                        if (dice >= threshold) {
                            const aType = (block.type || '').toLowerCase();
                            const bType = (other.type || '').toLowerCase();
                            const aW = Number(block.rectWidth) || 0;
                            const bW = Number(other.rectWidth) || 0;

                            let keep = block;
                            if (aKey.length !== bKey.length) {
                                keep = aKey.length > bKey.length ? block : other;
                            } else if (Math.abs(aW - bW) > 20) {
                                keep = aW > bW ? block : other;
                            } else if (aType === 'span' && bType !== 'span') {
                                keep = other;
                            } else if (bType === 'span' && aType !== 'span') {
                                keep = block;
                            }

                            if (keep === other) {
                                drop = true;
                                break;
                            } else {
                                other._dropped = true;
                            }
                        }
                    }
                }

                block._dropped = drop;
                kept.push(block);
                const newIndex = kept.length - 1;
                if (!drop) active.push(newIndex);
            }

            return kept.filter(b => !b._dropped);
        }

        const containedPruned = dropContainedNearDuplicates(uniqueBlocks);
        console.log(`包含关系去重后: ${uniqueBlocks.length} -> ${containedPruned.length}`);

        // 第三步：位置聚合去重（距离很近的相同内容只保留一个）
        const positionDeduped = [];
        const positionThreshold = 100; // 100px 范围内的重复内容只保留一个

        containedPruned.forEach((block, index) => {
            if (index === 0) {
                positionDeduped.push(block);
                return;
            }

            const prevBlock = positionDeduped[positionDeduped.length - 1];
            const positionDiff = block.position - prevBlock.position;
            const textSame = (block.key || normalizeKey(block.text)) === (prevBlock.key || normalizeKey(prevBlock.text));

            // 如果位置很近且文本相同，跳过
            if (positionDiff < positionThreshold && textSame) {
                console.log(`跳过相邻重复 (${positionDiff}px): ${block.text.substring(0, 40)}...`);
                return;
            }

            positionDeduped.push(block);
        });

        console.log(`位置聚合去重后: ${containedPruned.length} -> ${positionDeduped.length}`);

        // 第四步：格式化和拼接
        const lines = [];
        let lastType = '';
        let lastText = '';
        let lastKey = '';

        positionDeduped.forEach((block) => {
            const { text, type } = block;
            const isTableBlock = (block.table && (block.table.md || block.table.tsv)) || type === 'table';
            if (isTableBlock) {
                const tableText = mode === 'md'
                    ? (block.table?.mdExport || block.table?.md || text)
                    : (mode === 'copy'
                        ? (block.table?.md || text)
                        : (block.table?.tsv || block.table?.md || text));
                const tableKey = block.key || normalizeKey(block.table?.md || text);

                if (tableKey && tableKey === lastKey) {
                    return;
                }

                lines.push('\n' + tableText + '\n');
                lastType = 'table';
                lastText = tableText;
                lastKey = tableKey;
                return;
            }

            const trimmedText = normalizeExtractedText(text);
            const key = block.key || normalizeKey(trimmedText);
            const headingLevel = clampHeadingLevel(
                block.headingLevel ||
                (/^h[1-6]$/.test(type) ? parseInt(type[1], 10) : 0)
            );

            // 最后一道防线：跳过与上一个完全相同的文本
            if (key && key === lastKey) {
                return;
            }

            // 根据元素类型添加格式
            if (headingLevel) {
                lines.push('\n' + '#'.repeat(headingLevel) + ' ' + trimmedText + '\n');
                lastType = 'heading';
            } else if (type === 'li') {
                const bullet = (mode === 'md' || mode === 'copy') ? '- ' : '• ';
                lines.push(bullet + trimmedText);
                lastType = 'list';
            } else {
                if (lastType === 'heading' || lastType === 'list') {
                    lines.push('\n' + trimmedText);
                } else {
                    lines.push(trimmedText);
                }
                lastType = 'text';
            }

            lastText = trimmedText;
            lastKey = key;
        });

        let content = lines.join('\n');

        // 第五步：行级去重（最终清理）
        const contentLines = content.split('\n');
        const finalLines = [];
        const seenLongLineKeys = new Set();
        let lastLineKey = '';

        function isLikelyMdTableLine(trimmedLine) {
            if (!trimmedLine) return false;
            if (!trimmedLine.startsWith('|') || !trimmedLine.endsWith('|')) return false;
            let pipes = 0;
            for (let i = 0; i < trimmedLine.length; i++) {
                if (trimmedLine[i] === '|') pipes++;
                if (pipes >= 2) return true;
            }
            return false;
        }

        contentLines.forEach(line => {
            const trimmedLine = line.trim();
            if (isLikelyMdTableLine(trimmedLine)) {
                // 表格行不参与行级去重，否则会破坏表格结构（例如多表同分隔线）
                finalLines.push(line);
                lastLineKey = '';
                return;
            }

            const lineKey = normalizeKey(trimmedLine);

            // 修复偶发的“冒号断行”：上一行是标题/短语，下一行以冒号开头
            if ((trimmedLine.startsWith('：') || trimmedLine.startsWith(':')) && finalLines.length > 0) {
                finalLines[finalLines.length - 1] = finalLines[finalLines.length - 1].replace(/[ \t]+$/g, '') + trimmedLine;
                lastLineKey = normalizeKey(finalLines[finalLines.length - 1].trim());
                return;
            }

            // 跳过空行的重复
            if (trimmedLine === '' && finalLines.length > 0 && finalLines[finalLines.length - 1].trim() === '') {
                return;
            }

            // 邻近重复优先去掉（最常见的“重复一遍”问题）
            if (lineKey && lineKey === lastLineKey) return;

            // 对较长的行做全局去重，避免误伤短标题/小短句的正常重复
            if (lineKey && lineKey.length >= 20 && seenLongLineKeys.has(lineKey)) {
                console.log(`跳过重复行: ${trimmedLine.substring(0, 40)}...`);
                return;
            }

            finalLines.push(line);
            if (lineKey && lineKey.length >= 20) seenLongLineKeys.add(lineKey);
            lastLineKey = lineKey;
        });

        content = finalLines.join('\n');

        // 清理多余空行
        content = content.replace(/\n{4,}/g, '\n\n\n');
        content = content.replace(/[ \t]+\n/g, '\n');
        content = content.trim();

        console.log(`最终去重完成，内容长度: ${content.length} 字符，行数: ${finalLines.length}`);

        if (options && options.returnHtml) {
            return { text: content, html: formatBlocksToHtml(positionDeduped) };
        }

        return content;
    }

    function formatBlocksToHtml(positionDeduped) {
        const parts = [];
        let inList = false;

        function closeList() {
            if (inList) {
                parts.push('</ul>');
                inList = false;
            }
        }

        for (const block of positionDeduped || []) {
            const type = (block.type || '').toLowerCase();
            const isTableBlock = (block.table && block.table.html) || type === 'table';
            if (isTableBlock) {
                closeList();
                const html = block.table?.html;
                if (html) parts.push(html);
                continue;
            }

            const trimmedText = normalizeExtractedText(block.text || '');
            if (!trimmedText) continue;

            const headingLevel = clampHeadingLevel(
                block.headingLevel ||
                (/^h[1-6]$/.test(type) ? parseInt(type[1], 10) : 0)
            );

            if (headingLevel) {
                closeList();
                const level = clampHeadingLevel(headingLevel) || 2;
                parts.push(`<h${level}>${escapeHtml(trimmedText)}</h${level}>`);
                continue;
            }

            if (type === 'li') {
                if (!inList) {
                    parts.push('<ul>');
                    inList = true;
                }
                parts.push(`<li>${escapeHtml(trimmedText)}</li>`);
                continue;
            }

            closeList();
            parts.push(`<p>${escapeHtml(trimmedText)}</p>`);
        }

        closeList();
        return `<div>${parts.join('')}</div>`;
    }

    function deduplicateAndMergeForCopy(blocks) {
        const res = deduplicateAndMerge(blocks, 'copy', { returnHtml: true });
        if (typeof res === 'string') return { text: res, html: '' };
        return res;
    }

    // 创建进度UI
    function createProgressUI() {
        const ui = document.createElement('div');
        ui.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 30px 40px;
            border-radius: 10px;
            box-shadow: 0 5px 20px rgba(0,0,0,0.4);
            z-index: 99999999;
            text-align: center;
            min-width: 350px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        `;

        ui.innerHTML = `
            <div style="font-size: 18px; font-weight: bold; margin-bottom: 15px;" id="progress-text">正在初始化...</div>
            <div style="background: rgba(255,255,255,0.3); height: 8px; border-radius: 4px; overflow: hidden;">
                <div id="progress-bar" style="background: #28a745; height: 100%; width: 0%; transition: width 0.3s;"></div>
            </div>
            <div style="font-size: 12px; margin-top: 10px; opacity: 0.9;" id="progress-detail">准备中...</div>
        `;

        return ui;
    }

    // 更新进度
    function updateProgress(ui, text, percent) {
        const textEl = ui.querySelector('#progress-text');
        const barEl = ui.querySelector('#progress-bar');
        if (textEl) textEl.textContent = text;
        if (barEl) barEl.style.width = percent + '%';
    }

    // 睡眠函数
    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // 复制到剪贴板
    function copyToClipboard(text) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(() => {
                    showMessage('✅ 已复制 ' + text.length + ' 字符');
                }).catch(() => {
                    fallbackCopy(text);
                });
            } else {
                fallbackCopy(text);
            }
        } catch (e) {
            console.error('复制失败:', e);
            fallbackCopy(text);
        }
    }

    async function copyToClipboardRich(plainText, htmlText) {
        try {
            if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem && htmlText) {
                const item = new ClipboardItem({
                    'text/plain': new Blob([plainText], { type: 'text/plain' }),
                    'text/html': new Blob([htmlText], { type: 'text/html' }),
                });
                await navigator.clipboard.write([item]);
                showMessage('✅ 已复制 ' + plainText.length + ' 字符');
                return;
            }
        } catch (e) {
            // ignore and fallback
        }

        copyToClipboard(plainText);
    }

    function fallbackCopy(content) {
        try {
            const textarea = document.createElement('textarea');
            textarea.value = content;
            textarea.style.cssText = 'position: fixed; left: -9999px; top: 0;';
            document.body.appendChild(textarea);
            textarea.focus();
            textarea.select();

            const successful = document.execCommand('copy');
            document.body.removeChild(textarea);

            if (successful) {
                showMessage('✅ 已复制 ' + content.length + ' 字符');
            } else {
                showContentWindow(content);
            }
        } catch (e) {
            showContentWindow(content);
        }
    }

    function showContentWindow(content) {
        const win = window.open('', '_blank', 'width=800,height=600');
        if (win) {
            win.document.write(`
                <html>
                    <head>
                        <meta charset="UTF-8">
                        <title>飞书Wiki内容</title>
                        <style>
                            body { font-family: monospace; padding: 20px; white-space: pre-wrap; word-wrap: break-word; }
                            button { position: fixed; top: 10px; right: 10px; padding: 10px 20px; background: #1890ff; color: white; border: none; border-radius: 4px; cursor: pointer; }
                        </style>
                    </head>
                    <body>
                        <button onclick="navigator.clipboard.writeText(document.querySelector('pre').textContent).then(() => alert('已复制'))">复制全部</button>
                        <pre>${content}</pre>
                    </body>
                </html>
            `);
            win.document.close();
        } else {
            alert('❌ 复制失败，请允许弹出窗口！');
        }
    }

    // 导出文件
    function exportContent(content, type) {
        const ext = type === 'md' ? 'md' : 'txt';
        const mimeType = type === 'md' ? 'text/markdown' : 'text/plain';

        try {
            const blob = new Blob([content], { type: mimeType + ';charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `飞书Wiki_${getTimestamp()}.${ext}`;

            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();

            setTimeout(() => {
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
            }, 100);

            showMessage('✅ 已导出 ' + content.length + ' 字符');
        } catch (e) {
            console.error('导出失败:', e);
            showContentWindow(content);
        }
    }

    function showMessage(msg) {
        const toast = document.createElement('div');
        toast.textContent = msg;
        toast.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0, 0, 0, 0.8);
            color: white;
            padding: 12px 24px;
            border-radius: 6px;
            z-index: 9999999;
            font-size: 14px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        `;
        document.body.appendChild(toast);
        setTimeout(() => {
            toast.remove();
        }, 2000);
    }

    function getTimestamp() {
        const now = new Date();
        return now.getFullYear() +
               String(now.getMonth() + 1).padStart(2, '0') +
               String(now.getDate()).padStart(2, '0') + '_' +
               String(now.getHours()).padStart(2, '0') +
               String(now.getMinutes()).padStart(2, '0') +
               String(now.getSeconds()).padStart(2, '0');
    }

})();
