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

function processHtml(filePath, outPath) {
    var html = fs.readFileSync(filePath, 'utf8');

    // 1. 注入 TV 返回键监听到 <head>（若未注入过）
    if (html.indexOf('TV_BACK_KEY_INJECTED') === -1) {
        if (/<head[^>]*>/i.test(html)) {
            html = html.replace(/(<head[^>]*>)/i, '$1' + BACK_KEY_SNIPPET);
        } else {
            html = BACK_KEY_SNIPPET + html;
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
