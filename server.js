const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const HOSTNAME = 'localhost';

const server = http.createServer((req, res) => {
    // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    // Route for dashboard
    if (req.url === '/' || req.url === '/dashboard.html') {
        const filePath = path.join(__dirname, 'dashboard.html');
        fs.readFile(filePath, 'utf8', (err, data) => {
            if (err) {
                res.writeHead(404, { 'Content-Type': 'text/html' });
                res.end('<h1>404 - Dashboard Not Found</h1>');
                return;
            }
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(data);
        });
        return;
    }

    // 404 for other routes
    res.writeHead(404, { 'Content-Type': 'text/html' });
    res.end('<h1>404 - Page Not Found</h1><p>Visit <a href="/">http://localhost:3000</a> to access the dashboard.</p>');
});

server.listen(PORT, HOSTNAME, () => {
    console.log(`\n✅ Dashboard Server Started Successfully!\n`);
    console.log(`📊 Dashboard URL: http://${HOSTNAME}:${PORT}`);
    console.log(`🔗 Open in browser: http://localhost:${PORT}\n`);
    console.log(`Press Ctrl+C to stop the server\n`);
});
