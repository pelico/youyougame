// 把 index.html、_headers 等顶层静态资源复制到 dist/
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var DST = path.join(ROOT, 'dist');

function ensureDir(dir) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function copyFile(name) {
    var src = path.join(ROOT, name);
    var dst = path.join(DST, name);
    if (fs.existsSync(src)) {
        fs.copyFileSync(src, dst);
        console.log('copied:', name);
    }
}

ensureDir(DST);
['index.html', '_headers'].forEach(copyFile);
