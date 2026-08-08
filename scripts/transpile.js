// 把 games/*.html 里的内联 <script> 用 Babel 转成 ES5（目标 Chrome 37，
// 兼容安卓 5.1 旧 WebView），并在 <head> 注入 TV 返回键监听，
// 输出到 dist/games/*.html。源文件不修改。
'use strict';

var fs = require('fs');
var path = require('path');
var babel = require('@babel/core');

var SRC = path.join(__dirname, '..', 'games');
var DST = path.join(__dirname, '..', 'dist', 'games');

var BACK_KEY_MARKER = '<!--TV_BACK_KEY_INJECTED-->';
var BACK_KEY_SNIPPET =
    BACK_KEY_MARKER +
    '<script>(function(){' +
    'document.addEventListener("keydown",function(e){' +
    'var k=e.key,c=e.keyCode;' +
    'if(k==="Escape"||c===27||c===4){' +
    'e.preventDefault();' +
    'try{location.replace("../index.html");}catch(x){}' +
    '}' +
    '});' +
    '})();</script>';

// TV 大屏（横屏电视）隐藏触控 D-pad：电视用遥控器，D-pad 既无用又会因 grid
// 不支持而塌成一列挤占屏幕。min-width:900px 覆盖 1080p/4K TV，手机不触发。
// 保留 num-pad（数独数字面板，TV 触控可选）。
var TV_CSS_MARKER = '<!--TV_CSS_INJECTED-->';
var TV_CSS_SNIPPET =
    TV_CSS_MARKER +
    '<style>' +
    '@media (min-width:900px){.controls,.dpad,.touch-controls,.touch-grid{display:none !important}}' +
    '</style>';

function ensureDir(dir) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function transpileScript(code) {
    return babel.transformSync(code, {
        presets: [['@babel/preset-env', { targets: { chrome: '37' }, loose: true }]],
        sourceType: 'script',
        compact: false
    }).code;
}

// --- CSS 后处理：把 clamp()/min()/max() 转成单个值 ---
// 旧 WebView（Chrome 37 级别）不支持 CSS clamp/min/max，整条 declaration 会被丢弃，
// 导致 font-size/width 等变成默认值（字号 0、尺寸塌缩）。
// 这里在构建期把 clamp(a, b, c) → b（preferred）, min(a,b,..) → a, max(a,b,..) → 最后一个，
// 让旧 WebView 至少能渲染出一个合理值。
// 同时处理嵌套（如 clamp(8px, min(2vw, 16px), 32px)）。
function splitCssArgs(args) {
    var parts = [];
    var depth = 0;
    var cur = '';
    for (var k = 0; k < args.length; k++) {
        var ch = args[k];
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (ch === ',' && depth === 0) {
            parts.push(cur);
            cur = '';
        } else {
            cur += ch;
        }
    }
    if (cur.trim()) parts.push(cur);
    return parts;
}

function processCss(css) {
    var out = '';
    var i = 0;
    while (i < css.length) {
        var funcName = null;
        if (css.substr(i, 6) === 'clamp(') funcName = 'clamp';
        else if (css.substr(i, 4) === 'min(') funcName = 'min';
        else if (css.substr(i, 4) === 'max(') funcName = 'max';

        if (funcName) {
            var funcLen = funcName.length + 1; // 含 '('
            var depth = 1;
            var j = i + funcLen;
            while (j < css.length && depth > 0) {
                if (css[j] === '(') depth++;
                else if (css[j] === ')') depth--;
                j++;
            }
            // css[i..j) 是整个 "clamp(...)"，css[i+funcLen..j-1) 是参数（不含括号）
            var args = css.slice(i + funcLen, j - 1);
            // 递归处理参数内部嵌套的 clamp/min/max
            args = processCss(args);
            var parts = splitCssArgs(args);
            var replacement = '';
            if (funcName === 'clamp') {
                // clamp(min, preferred, max) → preferred
                replacement = parts.length >= 2 ? parts[1].trim() : (parts[0] ? parts[0].trim() : '0');
            } else if (funcName === 'min') {
                // min(a, b, ...) → 最后一个
                // 这些游戏里 min 常用于"限制最大尺寸"，参数顺序通常是 [相对值, 固定上限]，
                // 取最后一个（固定上限或 vh）在 TV 横屏上更不容易溢出。
                replacement = parts[parts.length - 1] ? parts[parts.length - 1].trim() : '0';
            } else {
                // max(a, b, ...) → 最后一个
                replacement = parts[parts.length - 1] ? parts[parts.length - 1].trim() : '0';
            }
            out += replacement;
            i = j;
        } else {
            out += css[i];
            i++;
        }
    }
    return out;
}

function processHtml(filePath, outPath) {
    var html = fs.readFileSync(filePath, 'utf8');

    // 1. 注入 TV 返回键监听 + 大屏隐藏 D-pad 的 CSS 到 <head>（若未注入过）
    if (html.indexOf('TV_BACK_KEY_INJECTED') === -1) {
        var snippet = BACK_KEY_SNIPPET + TV_CSS_SNIPPET;
        if (/<head[^>]*>/i.test(html)) {
            html = html.replace(/(<head[^>]*>)/i, '$1' + snippet);
        } else {
            html = snippet + html;
        }
    }

    // 2. 转译内联 <script>（跳过带 src 的外部脚本）
    html = html.replace(
        /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi,
        function (match, code) {
            if (!code || !code.trim()) return match;
            try {
                var transpiled = transpileScript(code);
                return '<script>' + transpiled + '</script>';
            } catch (err) {
                console.error('  Babel error in', path.basename(filePath), ':', err.message);
                return match; // 出错保留原文，避免破坏文件
            }
        }
    );

    // 3. CSS 后处理：把 <style> 块和 style="..." 属性里的 clamp()/min()/max()
    //    转成单个值（旧 WebView 不支持这些 CSS 函数，整条 declaration 会被丢弃）
    html = html.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, function (match, css) {
        return match.replace(css, processCss(css));
    });
    html = html.replace(/\bstyle\s*=\s*"([^"]*)"/gi, function (match, val) {
        return 'style="' + processCss(val) + '"';
    });
    html = html.replace(/\bstyle\s*=\s*'([^']*)'/gi, function (match, val) {
        return "style='" + processCss(val) + "'";
    });

    fs.writeFileSync(outPath, html, 'utf8');
}

ensureDir(DST);

var files = fs.readdirSync(SRC).filter(function (f) {
    return f.slice(-5).toLowerCase() === '.html';
});

var ok = 0;
var fail = 0;
files.forEach(function (f) {
    var src = path.join(SRC, f);
    var dst = path.join(DST, f);
    try {
        processHtml(src, dst);
        console.log('transpiled:', f);
        ok++;
    } catch (err) {
        console.error('FAILED:', f, err.message);
        fail++;
    }
});

console.log('Done. ok=' + ok + ' fail=' + fail);
if (fail > 0) process.exit(1);
