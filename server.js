const http = require('http');
const fs = require('fs/promises');
const path = require('path');

let webPush = null;

try {
    webPush = require('web-push');
} catch {
    webPush = null;
}

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'backend-data');
const DATA_FILE = path.join(DATA_DIR, 'app-data.json');
const SUBSCRIPTIONS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');
const NOTIFICATION_LOG_FILE = path.join(DATA_DIR, 'notification-log.json');
const VAPID_FILE = path.join(DATA_DIR, 'vapid-keys.json');
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:student-dashboard@example.com';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const DEFAULT_DATA = {
    dataVersion: 2,
    profile: {
        name: '',
        branch: '',
        rollNumber: '',
        phoneNumber: '',
        semester: '',
        year: ''
    },
    timetable: [],
    assignments: [],
    notes: [],
    notesLink: '',
    settings: {
        cloudSyncEnabled: true,
        notificationsEnabled: true
    }
};

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml; charset=utf-8',
    '.ico': 'image/x-icon'
};

function normalizeData(data) {
    const source = data && typeof data === 'object' ? data : {};

    return {
        ...DEFAULT_DATA,
        ...source,
        profile: {
            ...DEFAULT_DATA.profile,
            ...(source.profile || {})
        },
        timetable: Array.isArray(source.timetable) ? source.timetable : [],
        assignments: Array.isArray(source.assignments) ? source.assignments : [],
        notes: Array.isArray(source.notes) ? source.notes : [],
        settings: {
            ...DEFAULT_DATA.settings,
            ...(source.settings || {})
        }
    };
}

async function ensureDataFile() {
    await fs.mkdir(DATA_DIR, { recursive: true });

    try {
        await fs.access(DATA_FILE);
    } catch {
        await fs.writeFile(DATA_FILE, JSON.stringify(DEFAULT_DATA, null, 2));
    }
}

async function readData() {
    await ensureDataFile();

    try {
        const data = JSON.parse(await fs.readFile(DATA_FILE, 'utf8'));
        return normalizeData(data);
    } catch {
        await writeData(DEFAULT_DATA);
        return normalizeData(DEFAULT_DATA);
    }
}

async function writeData(data) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const normalized = normalizeData(data);
    await fs.writeFile(DATA_FILE, JSON.stringify(normalized, null, 2));
    return normalized;
}

async function readJsonFile(filePath, fallbackValue) {
    try {
        return JSON.parse(await fs.readFile(filePath, 'utf8'));
    } catch {
        return fallbackValue;
    }
}

async function writeJsonFile(filePath, value) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(value, null, 2));
}

async function getVapidKeys() {
    if (!webPush) throw new Error('Install dependencies with npm install before using Web Push.');

    const existingKeys = await readJsonFile(VAPID_FILE, null);
    if (existingKeys?.publicKey && existingKeys?.privateKey) return existingKeys;

    const keys = webPush.generateVAPIDKeys();
    await writeJsonFile(VAPID_FILE, keys);
    return keys;
}

async function configureWebPush() {
    if (!webPush) return;

    const keys = await getVapidKeys();
    webPush.setVapidDetails(VAPID_SUBJECT, keys.publicKey, keys.privateKey);
}

async function readSubscriptions() {
    const subscriptions = await readJsonFile(SUBSCRIPTIONS_FILE, []);
    return Array.isArray(subscriptions) ? subscriptions : [];
}

async function writeSubscriptions(subscriptions) {
    await writeJsonFile(SUBSCRIPTIONS_FILE, subscriptions);
}

async function saveSubscription(subscription) {
    if (!subscription?.endpoint) throw new Error('Invalid push subscription');

    const subscriptions = await readSubscriptions();
    const filtered = subscriptions.filter(item => item.endpoint !== subscription.endpoint);
    filtered.push(subscription);
    await writeSubscriptions(filtered);
    return filtered.length;
}

async function deleteSubscription(endpoint) {
    const subscriptions = await readSubscriptions();
    const filtered = subscriptions.filter(item => item.endpoint !== endpoint);
    await writeSubscriptions(filtered);
    return filtered.length;
}

async function readNotificationLog() {
    const log = await readJsonFile(NOTIFICATION_LOG_FILE, {});
    return log && typeof log === 'object' ? log : {};
}

async function writeNotificationLog(log) {
    await writeJsonFile(NOTIFICATION_LOG_FILE, log);
}

function minutesFromTime(time) {
    const [hours, minutes] = String(time || '').split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
    return hours * 60 + minutes;
}

function todayKey(now = new Date()) {
    return now.toISOString().slice(0, 10);
}

function buildNotificationPayload(title, body, tag, urgency = 'default') {
    return {
        title,
        body,
        tag,
        url: '/',
        requireInteraction: urgency === 'urgent'
    };
}

async function sendToAllSubscribers(payload) {
    if (!webPush) return 0;

    const subscriptions = await readSubscriptions();
    const activeSubscriptions = [];
    let sentCount = 0;

    for (const subscription of subscriptions) {
        try {
            await webPush.sendNotification(subscription, JSON.stringify(payload));
            activeSubscriptions.push(subscription);
            sentCount += 1;
        } catch (error) {
            if (error.statusCode !== 404 && error.statusCode !== 410) {
                activeSubscriptions.push(subscription);
                console.warn('Push send failed:', error.message || error);
            }
        }
    }

    if (activeSubscriptions.length !== subscriptions.length) {
        await writeSubscriptions(activeSubscriptions);
    }

    return sentCount;
}

async function sendScheduledNotifications() {
    if (!webPush) return;

    const data = await readData();
    if (!data.settings.notificationsEnabled) return;

    const subscriptions = await readSubscriptions();
    if (subscriptions.length === 0) return;

    const now = new Date();
    const log = await readNotificationLog();
    const sentAt = now.toISOString();
    const dayName = DAYS[now.getDay()];
    const dateKey = todayKey(now);
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    for (const cls of data.timetable.filter(item => item.day === dayName)) {
        const classMinutes = minutesFromTime(cls.startTime);
        if (classMinutes === null) continue;

        const diff = classMinutes - currentMinutes;
        const key = `class:${dateKey}:${cls.id || cls.subject}:${cls.startTime}`;

        if ((diff === 10 || diff === 5 || diff === 2) && !log[key]) {
            const body = `${cls.subject} starts at ${cls.startTime} in ${cls.location || 'your class location'}.`;
            await sendToAllSubscribers(buildNotificationPayload('Class Reminder', body, key, 'class'));
            log[key] = sentAt;
        }
    }

    for (const assignment of data.assignments.filter(item => item.status === 'Pending')) {
        const deadline = new Date(assignment.deadline);
        if (Number.isNaN(deadline.getTime())) continue;

        const hoursLeft = (deadline - now) / (1000 * 60 * 60);
        if (hoursLeft <= 0) continue;

        let windowKey = '';
        let title = '';
        let body = '';

        if (hoursLeft <= 1) {
            windowKey = '1h';
            title = 'Final Hour!';
            body = `${assignment.title} is due in 1 hour.`;
        } else if (hoursLeft <= 3) {
            windowKey = '3h';
            title = 'Urgent!';
            body = `${assignment.title} is due in 3 hours.`;
        } else if (hoursLeft <= 24) {
            windowKey = '24h';
            title = 'Deadline Alert';
            body = `${assignment.title} is due in less than 24 hours.`;
        }

        if (!windowKey) continue;

        const key = `assignment:${assignment.id || assignment.title}:${windowKey}`;
        if (!log[key]) {
            await sendToAllSubscribers(buildNotificationPayload(title, body, key, windowKey === '24h' ? 'default' : 'urgent'));
            log[key] = sentAt;
        }
    }

    await writeNotificationLog(log);
}

function sendJson(response, statusCode, payload) {
    response.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    });
    response.end(JSON.stringify(payload));
}

function readRequestBody(request) {
    return new Promise((resolve, reject) => {
        let body = '';

        request.on('data', chunk => {
            body += chunk;
            if (body.length > 1_000_000) {
                request.destroy();
                reject(new Error('Request body too large'));
            }
        });

        request.on('end', () => resolve(body));
        request.on('error', reject);
    });
}

async function handleApi(request, response, pathname) {
    if (request.method === 'OPTIONS') {
        sendJson(response, 200, { ok: true });
        return;
    }

    if (pathname === '/api/health' && request.method === 'GET') {
        sendJson(response, 200, { ok: true });
        return;
    }

    if (pathname === '/api/data' && request.method === 'GET') {
        sendJson(response, 200, await readData());
        return;
    }

    if (pathname === '/api/data' && (request.method === 'PUT' || request.method === 'POST')) {
        try {
            const body = await readRequestBody(request);
            const saved = await writeData(JSON.parse(body || '{}'));
            sendJson(response, 200, saved);
        } catch (error) {
            sendJson(response, 400, { error: error.message || 'Invalid data' });
        }
        return;
    }

    if (pathname === '/api/push/public-key' && request.method === 'GET') {
        try {
            const keys = await getVapidKeys();
            sendJson(response, 200, { publicKey: keys.publicKey });
        } catch (error) {
            sendJson(response, 503, { error: error.message || 'Push is not configured' });
        }
        return;
    }

    if (pathname === '/api/push/subscribe' && request.method === 'POST') {
        try {
            const body = JSON.parse(await readRequestBody(request) || '{}');
            const count = await saveSubscription(body.subscription);
            sendJson(response, 200, { ok: true, subscribers: count });
        } catch (error) {
            sendJson(response, 400, { error: error.message || 'Invalid subscription' });
        }
        return;
    }

    if (pathname === '/api/push/unsubscribe' && request.method === 'POST') {
        try {
            const body = JSON.parse(await readRequestBody(request) || '{}');
            const count = await deleteSubscription(body.endpoint);
            sendJson(response, 200, { ok: true, subscribers: count });
        } catch (error) {
            sendJson(response, 400, { error: error.message || 'Invalid unsubscribe request' });
        }
        return;
    }

    if (pathname === '/api/push/test' && request.method === 'POST') {
        try {
            const sent = await sendToAllSubscribers(buildNotificationPayload(
                'Student Dashboard Test',
                'Push notifications are working.',
                `test:${Date.now()}`
            ));
            sendJson(response, 200, { ok: true, sent });
        } catch (error) {
            sendJson(response, 500, { error: error.message || 'Could not send test push' });
        }
        return;
    }

    sendJson(response, 404, { error: 'Not found' });
}

async function serveStatic(response, pathname) {
    const requestedPath = pathname === '/' ? '/index.html' : pathname;
    const decodedPath = decodeURIComponent(requestedPath);
    const filePath = path.normalize(path.join(ROOT_DIR, decodedPath));

    if (!filePath.startsWith(ROOT_DIR) || filePath.startsWith(DATA_DIR)) {
        response.writeHead(403);
        response.end('Forbidden');
        return;
    }

    try {
        const content = await fs.readFile(filePath);
        const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
        response.writeHead(200, { 'Content-Type': contentType });
        response.end(content);
    } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Not found');
    }
}

const server = http.createServer(async (request, response) => {
    const { pathname } = new URL(request.url, `http://${request.headers.host}`);

    try {
        if (pathname.startsWith('/api/')) {
            await handleApi(request, response, pathname);
            return;
        }

        await serveStatic(response, pathname);
    } catch (error) {
        sendJson(response, 500, { error: error.message || 'Server error' });
    }
});

Promise.all([ensureDataFile(), configureWebPush()]).then(() => {
    if (!webPush) {
        console.warn('Web Push is disabled. Run npm install to install the web-push dependency.');
    }

    server.listen(PORT, '0.0.0.0', () => {
        console.log(`Student Dashboard running at http://localhost:${PORT}`);
        console.log('Use your laptop IPv4 address with this port to open it on mobile.');
    });

    setInterval(() => {
        sendScheduledNotifications().catch(error => {
            console.warn('Scheduled notification check failed:', error.message || error);
        });
    }, 60 * 1000);
});
