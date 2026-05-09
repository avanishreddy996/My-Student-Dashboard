# Student Dashboard Website

This folder contains the website and a small Node.js backend.

## Files

- `index.html` - main website
- `style.css` - design
- `script.js` - app logic
- `manifest.json` - installable app metadata
- `server.js` - backend and static file server
- `backend-data/app-data.json` - saved app data
- `backend-data/push-subscriptions.json` - saved mobile push subscriptions
- `backend-data/notification-log.json` - notification send history
- `service-worker.js` - receives push notifications when the app is closed

## Run On Laptop

Open PowerShell in this folder and run:

```powershell
npm install
```

Then start the server:

```powershell
node server.js
```

Then open:

```text
http://localhost:3000
```

## Open On Mobile

Keep the laptop server running. Make sure your phone and laptop are on the same Wi-Fi.

Find your laptop IPv4 address:

```powershell
ipconfig
```

On your phone, open:

```text
http://YOUR-IP:3000
```

Example:

```text
http://192.168.1.5:3000
```

## Data Storage

Timetable, assignments, profile, notes link, and settings are saved in:

```text
backend-data/app-data.json
```

The app also keeps a local browser backup. When opened through `node server.js`, the backend data is shared across devices using the same server.

## Real Mobile Push Notifications

Real background notifications require:

- HTTPS hosting, except `localhost` while testing
- Notification permission from the user
- The backend running continuously
- `npm install` completed so the `web-push` package is available
- On iPhone/iPad, add the site to the Home Screen before enabling notifications

When the backend is running, the app subscribes the mobile browser after notification permission is granted. Subscriptions are saved in:

```text
backend-data/push-subscriptions.json
```

The backend checks every minute and sends:

- Class reminder: 10 minutes before class
- Assignment deadline: 24 hours, 3 hours, or 1 hour before the deadline

If the phone is fully powered off, notifications appear only after the phone turns back on and reconnects. If the screen is locked or the app is closed, push notifications can still arrive when the site is installed/supported and hosted with HTTPS.
