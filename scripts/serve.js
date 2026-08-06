// 本地预览 dist/ 用：node scripts/serve.js [port]
'use strict';

var fs = require('fs');
var path = require('path');
var http = require('http');
var url = require('url');

var ROOT = path.join(__dirname, '..', 'dist');
var PORT = parseInt(process.argv[2] || '8080', 10);

if (!fs.existsSync(ROOT)) {
    console.error('dist/ 不存在，请先运行 npm run build');
    process.exit(1);
}

var TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml'
};

var server = http.createServer(function (req, res) {
    var pathname = decodeURIComponent(url.parse(req.url).pathname);
    var filePath = path.join(ROOT, pathname);
    if (filePath.indexOf(ROOT) !== 0) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }
    if (fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found: ' + pathname);
        return;
    }
    var ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, function () {
    console.log('serving dist/ at http://localhost:' + PORT + '/');
});
