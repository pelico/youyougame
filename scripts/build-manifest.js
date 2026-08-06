// 扫描 games/ 目录，解析每个 HTML 的 <title> 和 <meta name="game-*">，
// 输出 dist/manifest.json 供 index.html 运行时 fetch。
// 没有 meta 的游戏会用 <title> 作名称，icon 兜底 🎮。
'use strict';

var fs = require('fs');
var path = require('path');

var SRC = path.join(__dirname, '..', 'games');
var OUT = path.join(__dirname, '..', 'dist', 'manifest.json');

function ensureDir(dir) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function getMeta(html, name) {
    // 匹配 <meta name="game-icon" content="xxx">
    var re = new RegExp('<meta\\s+name=["\']' + name + '["\']\\s+content=["\']([^"\']*)["\']', 'i');
    var m = html.match(re);
    return m ? m[1] : '';
}

function getTitle(html) {
    var m = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    return m ? m[1].trim() : '';
}

function isLikelyEmpty(html) {
    // 去掉标签和空白后内容极少，视为空文件
    var text = html.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
    return text.length < 3;
}

ensureDir(path.dirname(OUT));

var files = fs.readdirSync(SRC).filter(function (f) {
    return f.slice(-5).toLowerCase() === '.html';
});

var games = [];
files.forEach(function (f) {
    var html = fs.readFileSync(path.join(SRC, f), 'utf8');
    if (isLikelyEmpty(html)) {
        console.log('skip (empty):', f);
        return;
    }
    var name = getMeta(html, 'game-name') || getTitle(html) || f;
    var icon = getMeta(html, 'game-icon') || '🎮';
    var desc = getMeta(html, 'game-desc') || '';
    var tag = getMeta(html, 'game-tag') || '';
    games.push({
        file: f,
        name: name,
        icon: icon,
        desc: desc,
        tag: tag
    });
});

// 按名称排序，让首页稳定
games.sort(function (a, b) {
    return a.name.localeCompare(b.name, 'zh-Hans-CN');
});

fs.writeFileSync(OUT, JSON.stringify({ games: games }, null, 2), 'utf8');
console.log('manifest written:', games.length, 'games ->', OUT);
