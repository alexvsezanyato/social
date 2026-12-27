import {createServer} from 'node:http';
import pg from 'pg';

const db = new pg.Client({keepAlive: true});
const streams = new Map();

// Restart with a fresh LISTEN connection. Browsers resync from HTTP on every open.
db.on('error', error => {
    console.error(error.message);
    process.exit(1);
});
db.on('end', () => process.exit(1));
db.on('notification', ({payload}) => {
    const {id, senderId, recipientId} = JSON.parse(payload);
    for (const user of [senderId, recipientId]) {
        for (const response of streams.get(user) ?? []) {
            // No private text in NOTIFY or SSE. The API checks access on each read.
            if (!response.write('id: ' + id + '\nevent: message:created\ndata: ' + id + '\n\n')) {
                response.destroy();
            }
        }
    }
});
await db.connect();
await db.query('LISTEN social_messages');

createServer((req, res) => {
    // Nginx replaces this header with the result of its internal auth request.
    const user = Number(req.headers['x-user-id']);
    if (req.method !== 'GET' || !Number.isSafeInteger(user) || user < 1) {
        res.writeHead(403).end();
        return;
    }

    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'private, no-store',
        'X-Accel-Buffering': 'no',
    });
    const clients = streams.get(user) ?? new Set();
    streams.set(user, clients);
    clients.add(res);
    res.write('retry: 2000\n\n');
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 20000);
    // Recheck the session periodically through Nginx.
    const expiry = setTimeout(() => res.end(), 300000);
    res.on('close', () => {
        clearInterval(heartbeat);
        clearTimeout(expiry);
        clients.delete(res);
        if (!clients.size) streams.delete(user);
    });
}).listen(8080);
