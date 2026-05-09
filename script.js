
const ADMIN_EMAILS = ['avanishreddy07@gmail.com'];
let currentUser = null;

function getUsers(){
    return JSON.parse(localStorage.getItem('studentDashboardUsers') || '{}');
}

function saveUsers(users){
    localStorage.setItem('studentDashboardUsers', JSON.stringify(users));
}

function loginUser(event){
    event.preventDefault();

    const email = document.getElementById('loginEmail').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;

    let users = getUsers();

    if(!users[email]){
        users[email] = {
            password,
            role: ADMIN_EMAILS.includes(email) ? 'admin' : 'user',
            data: getDefaultAppData()
        };
    }

    if(users[email].password !== password){
        alert('Wrong password');
        return;
    }

    currentUser = email;
    appData = users[email].data || getDefaultAppData();

    saveUsers(users);

    document.getElementById('authScreen').style.display='none';
    document.getElementById('app').style.display='block';

    updateHeader();
    renderAssignments();
    renderTimetable();
    updateTimer();
    updateNextClass();
    updateNextClassVisibility();

    requestNotificationPermission();
}


﻿// ==================== DATA STORE ====================
        const DEFAULT_APP_DATA = {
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
                notificationsEnabled: true,
                showNextClassCard: true
            }
        };

        let appData = getDefaultAppData();

        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const API_URL = '/api/data';
        const PUSH_PUBLIC_KEY_URL = '/api/push/public-key';
        const PUSH_SUBSCRIBE_URL = '/api/push/subscribe';
        const PUSH_UNSUBSCRIBE_URL = '/api/push/unsubscribe';
        const SERVICE_WORKER_URL = 'service-worker.js';
        let currentDay = days[new Date().getDay()];
        let currentTab = 'home';
        let timerInterval;
        let notificationInterval;
        let backendAvailable = false;

        function getDefaultAppData() {
            return JSON.parse(JSON.stringify(DEFAULT_APP_DATA));
        }

        function isLegacyClassSample(cls) {
            const sampleSubjects = ['Data Structures', 'Algorithms', 'Database Systems', 'Web Development', 'Operating Systems', 'Machine Learning'];
            return sampleSubjects.includes(cls.subject) && ['1', '2', '3', '4', '5', '6'].includes(String(cls.id));
        }

        function isLegacyAssignmentSample(assignment) {
            const sampleTitles = ['Algorithm Analysis Report', 'DBMS Project Phase 1'];
            return sampleTitles.includes(assignment.title) && ['1', '2'].includes(String(assignment.id));
        }

        function removeLegacySamples(data) {
            return {
                ...data,
                timetable: data.timetable.filter(cls => !isLegacyClassSample(cls)),
                assignments: data.assignments.filter(assignment => !isLegacyAssignmentSample(assignment))
            };
        }

        function normalizeAppData(data) {
            const defaults = getDefaultAppData();
            const source = data && typeof data === 'object' ? data : {};

            let normalized = {
                ...defaults,
                ...source,
                profile: {
                    ...defaults.profile,
                    ...(source.profile || {})
                },
                timetable: Array.isArray(source.timetable) ? source.timetable : defaults.timetable,
                assignments: Array.isArray(source.assignments) ? source.assignments : defaults.assignments,
                notes: Array.isArray(source.notes) ? source.notes : defaults.notes,
                settings: {
                    ...defaults.settings,
                    ...(source.settings || {})
                }
            };

            if (source.dataVersion !== defaults.dataVersion) {
                normalized = removeLegacySamples(normalized);
            }

            normalized.dataVersion = defaults.dataVersion;
            return normalized;
        }

        function canUseBackend() {
            return location.protocol === 'http:' || location.protocol === 'https:';
        }

        function escapeHtml(value) {
            return String(value ?? '').replace(/[&<>"']/g, character => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[character]));
        }

        function formatDateTime(value) {
            const date = new Date(value);
            if (Number.isNaN(date.getTime())) return 'No deadline';

            return date.toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
            });
        }

        // ==================== 3D BACKGROUND ====================
        function initBackground() {
            const bg = document.getElementById('bg3d');
            for (let i = 0; i < 30; i++) {
                const particle = document.createElement('div');
                particle.className = 'particle';
                particle.style.left = Math.random() * 100 + '%';
                particle.style.top = Math.random() * 100 + '%';
                particle.style.animationDelay = Math.random() * 15 + 's';
                particle.style.animationDuration = (10 + Math.random() * 10) + 's';
                particle.style.width = (2 + Math.random() * 4) + 'px';
                particle.style.height = particle.style.width;
                bg.appendChild(particle);
            }
        }

        // ==================== CUSTOM CURSOR ====================
        function initCustomCursor() {
            const finePointer = window.matchMedia('(pointer: fine)').matches;
            const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            const ring = document.getElementById('cursorRing');
            const dot = document.getElementById('cursorDot');

            if (!finePointer || reducedMotion || !ring || !dot) return;

            const root = document.documentElement;
            const interactiveSelector = 'a, button, input, select, textarea, [onclick], .day-tab, .nav-item, .card-3d, .toggle-switch';
            let pointerX = 0;
            let pointerY = 0;
            let ringX = 0;
            let ringY = 0;
            let started = false;

            function animateCursor() {
                ringX += (pointerX - ringX) * 0.2;
                ringY += (pointerY - ringY) * 0.2;
                root.style.setProperty('--cursor-ring-x', `${ringX}px`);
                root.style.setProperty('--cursor-ring-y', `${ringY}px`);
                requestAnimationFrame(animateCursor);
            }

            document.addEventListener('pointermove', (event) => {
                if (event.pointerType !== 'mouse') return;

                pointerX = event.clientX;
                pointerY = event.clientY;
                root.style.setProperty('--cursor-dot-x', `${pointerX}px`);
                root.style.setProperty('--cursor-dot-y', `${pointerY}px`);
                document.body.classList.add('cursor-ready');

                const target = event.target;
                const isInteractive = target instanceof Element && target.closest(interactiveSelector);
                document.body.classList.toggle('cursor-hover', Boolean(isInteractive));

                if (!started) {
                    started = true;
                    ringX = pointerX;
                    ringY = pointerY;
                    animateCursor();
                }
            });

            document.addEventListener('pointerdown', (event) => {
                if (event.pointerType === 'mouse') document.body.classList.add('cursor-down');
            });

            document.addEventListener('pointerup', () => {
                document.body.classList.remove('cursor-down');
            });

            document.addEventListener('mouseleave', () => {
                document.body.classList.remove('cursor-ready', 'cursor-hover', 'cursor-down');
            });
        }

        // ==================== LOCAL STORAGE ====================
        function saveToStorage() {
            
if(currentUser){
    const users = getUsers();
    if(users[currentUser]){
        users[currentUser].data = appData;
        saveUsers(users);
    }
}
localStorage.setItem('studentDashboardData', JSON.stringify(appData));


            if (!canUseBackend() || !appData.settings.cloudSyncEnabled) return;

            fetch(API_URL, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(appData)
            }).then(response => {
                backendAvailable = response.ok;
            }).catch(() => {
                backendAvailable = false;
            });
        }

        async function loadFromStorage() {
            const stored = localStorage.getItem('studentDashboardData');
            if (stored) {
                try {
                    appData = normalizeAppData(JSON.parse(stored));
                    
if(currentUser){
    const users = getUsers();
    if(users[currentUser]){
        users[currentUser].data = appData;
        saveUsers(users);
    }
}
localStorage.setItem('studentDashboardData', JSON.stringify(appData));

                } catch {
                    appData = getDefaultAppData();
                }
            }

            if (!canUseBackend() || appData.settings.cloudSyncEnabled === false) return;

            try {
                const response = await fetch(API_URL, { cache: 'no-store' });
                if (!response.ok) throw new Error('Backend unavailable');

                appData = normalizeAppData(await response.json());
                backendAvailable = true;
                
if(currentUser){
    const users = getUsers();
    if(users[currentUser]){
        users[currentUser].data = appData;
        saveUsers(users);
    }
}
localStorage.setItem('studentDashboardData', JSON.stringify(appData));

                if (appData.dataVersion === DEFAULT_APP_DATA.dataVersion) {
                    saveToStorage();
                }
            } catch {
                backendAvailable = false;
            }
        }

        function updateSettingsControls() {
            document.getElementById('cloudSyncToggle').classList.toggle('active', appData.settings.cloudSyncEnabled);
            document.getElementById('notifToggle').classList.toggle('active', appData.settings.notificationsEnabled);
        }

        // ==================== PROFILE ====================
        function openProfile() {
            document.getElementById('profileModal').classList.add('active');
            document.getElementById('inputName').value = appData.profile.name;
            document.getElementById('inputBranch').value = appData.profile.branch;
            document.getElementById('inputRoll').value = appData.profile.rollNumber;
            document.getElementById('inputPhone').value = appData.profile.phoneNumber;
            document.getElementById('inputSemester').value = appData.profile.semester;
            document.getElementById('inputYear').value = appData.profile.year;
        }

        function closeProfile() {
            document.getElementById('profileModal').classList.remove('active');
        }

        function saveProfile(e) {
            e.preventDefault();
            appData.profile.name = document.getElementById('inputName').value;
            appData.profile.branch = document.getElementById('inputBranch').value;
            appData.profile.rollNumber = document.getElementById('inputRoll').value;
            appData.profile.phoneNumber = document.getElementById('inputPhone').value;
            appData.profile.semester = document.getElementById('inputSemester').value;
            appData.profile.year = document.getElementById('inputYear').value;
            saveToStorage();
            updateHeader();
            closeProfile();
            showToast('Profile Saved', 'Your details have been updated successfully!');
        }

        function updateHeader() {
            const name = appData.profile.name || 'Student';
            document.getElementById('userName').textContent = name;
            document.getElementById('profileAvatar').textContent = name.charAt(0).toUpperCase();
        }

        // ==================== ASSIGNMENT TIMER ====================
        function updateTimer() {
            const pending = appData.assignments.filter(a => a.status === 'Pending');
            if (pending.length === 0) {
                document.getElementById('assignmentTitle').textContent = 'No pending assignments!';
                document.getElementById('assignmentSubject').textContent = 'You\'re all caught up';
                document.getElementById('days').textContent = '00';
                document.getElementById('hours').textContent = '00';
                document.getElementById('minutes').textContent = '00';
                document.getElementById('seconds').textContent = '00';
                return;
            }

            pending.sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
            const next = pending[0];
            const deadline = new Date(next.deadline);
            const now = new Date();
            const diff = deadline - now;

            if (diff <= 0) {
                next.status = 'Overdue';
                saveToStorage();
                renderAssignments();
                updateTimer();
                return;
            }

            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((diff % (1000 * 60)) / 1000);

            document.getElementById('days').textContent = String(days).padStart(2, '0');
            document.getElementById('hours').textContent = String(hours).padStart(2, '0');
            document.getElementById('minutes').textContent = String(minutes).padStart(2, '0');
            document.getElementById('seconds').textContent = String(seconds).padStart(2, '0');
            document.getElementById('assignmentTitle').textContent = next.title;
            document.getElementById('assignmentSubject').textContent = next.subject + ' - Due ' + deadline.toLocaleDateString();

            // Update urgency colors
            const units = document.querySelectorAll('.timer-unit .number');
            units.forEach(u => {
                u.classList.remove('timer-urgent-green', 'timer-urgent-yellow', 'timer-urgent-red');
                if (days > 3) u.classList.add('timer-urgent-green');
                else if (days >= 1) u.classList.add('timer-urgent-yellow');
                else u.classList.add('timer-urgent-red');
            });
        }

        // ==================== NEXT CLASS ====================
        function updateNextClass() {
            const todayClasses = appData.timetable.filter(c => c.day === currentDay);
            const now = new Date();
            const currentTime = now.getHours() * 60 + now.getMinutes();

            let nextClass = null;
            for (const cls of todayClasses) {
                const [h, m] = cls.startTime.split(':').map(Number);
                const classTime = h * 60 + m;
                if (classTime > currentTime) {
                    nextClass = cls;
                    break;
                }
            }

            if (nextClass) {
                document.getElementById('nextClassName').textContent = nextClass.subject;
                document.getElementById('nextClassTime').textContent = nextClass.startTime + ' - ' + nextClass.endTime;
                document.getElementById('nextClassLocation').textContent = nextClass.location;
            } else {
                document.getElementById('nextClassName').textContent = 'No more classes today!';
                document.getElementById('nextClassTime').textContent = '--:--';
                document.getElementById('nextClassLocation').textContent = 'Enjoy your free time';
            }
        }

        // ==================== TIMETABLE ====================
        function initDayTabs() {
            const tabsContainer = document.getElementById('dayTabs');
            tabsContainer.innerHTML = '';
            days.forEach(day => {
                const tab = document.createElement('div');
                tab.className = 'day-tab' + (day === currentDay ? ' active' : '');
                tab.textContent = day.slice(0, 3);
                tab.onclick = () => selectDay(day, tab);
                tabsContainer.appendChild(tab);
            });
        }

        function selectDay(day, selectedTab) {
            currentDay = day;
            document.querySelectorAll('.day-tab').forEach(t => t.classList.remove('active'));
            selectedTab.classList.add('active');
            renderTimetable();
            updateNextClass();
        }

        function renderTimetable() {
            const list = document.getElementById('timetableList');
            const dayClasses = appData.timetable.filter(c => c.day === currentDay);

            if (dayClasses.length === 0) {
                list.innerHTML = `
                    <div class="empty-state">
                        <p>No classes scheduled for ${currentDay}</p>
                        <button class="btn-primary btn-inline" onclick="showAddClass()">Add Class</button>
                    </div>
                `;
                return;
            }

            dayClasses.sort((a, b) => a.startTime.localeCompare(b.startTime));
            list.innerHTML = dayClasses.map(cls => `
                <div class="class-item">
                    <div class="class-time">
                        <div class="start">${escapeHtml(cls.startTime)}</div>
                        <div class="end">${escapeHtml(cls.endTime)}</div>
                    </div>
                    <div class="class-divider"></div>
                    <div class="class-details">
                        <h4>${escapeHtml(cls.subject)}</h4>
                        <p>${escapeHtml(cls.location)} - ${escapeHtml(cls.instructor)}</p>
                    </div>
                    <div class="item-actions">
                        <button class="btn-danger" onclick="deleteClass('${escapeHtml(cls.id)}')">Delete</button>
                    </div>
                </div>
            `).join('');
        }

        function deleteClass(id) {
            const cls = appData.timetable.find(item => String(item.id) === String(id));
            appData.timetable = appData.timetable.filter(item => String(item.id) !== String(id));
            saveToStorage();
            renderTimetable();
            updateNextClass();
            showToast('Class Deleted', `${cls?.subject || 'Class'} has been removed.`);
        }

        // ==================== ASSIGNMENTS LIST ====================
        function renderAssignments() {
            const list = document.getElementById('assignmentsList');
            if (!list) return;

            const assignments = [...appData.assignments].sort((a, b) => new Date(a.deadline) - new Date(b.deadline));

            if (assignments.length === 0) {
                list.innerHTML = `
                    <div class="empty-state">
                        <p>No assignments added yet</p>
                        <button class="btn-primary btn-inline" onclick="showAddAssignment()">Add Assignment</button>
                    </div>
                `;
                return;
            }

            list.innerHTML = assignments.map(assignment => `
                <div class="assignment-item">
                    <div class="assignment-main">
                        <h4>${escapeHtml(assignment.title)}</h4>
                        <p>${escapeHtml(assignment.subject)} - Due ${escapeHtml(formatDateTime(assignment.deadline))}</p>
                        <p>${escapeHtml(assignment.question || '')}</p>
                        <div class="assignment-meta">
                            <span>${escapeHtml(assignment.priority || 'Normal')}</span>
                            <span>${escapeHtml(assignment.status || 'Pending')}</span>
                        </div>
                    </div>
                    <div class="item-actions">
                        <button class="btn-danger" onclick="deleteAssignment('${escapeHtml(assignment.id)}')">Delete</button>
                    </div>
                </div>
            `).join('');
        }

        function deleteAssignment(id) {
            const assignment = appData.assignments.find(item => String(item.id) === String(id));
            appData.assignments = appData.assignments.filter(item => String(item.id) !== String(id));
            saveToStorage();
            renderAssignments();
            updateTimer();
            showToast('Assignment Deleted', `${assignment?.title || 'Assignment'} has been removed.`);
        }

        // ==================== NOTES ====================
        const DEFAULT_DRIVE_LINK = 'https://drive.google.com/drive/u/0/folders/1_barRJ_tEIlq7Pp6NZwbiQa1p5DTMof0';

        function getNotesLink() {
            return appData.notesLink || DEFAULT_DRIVE_LINK;
        }

        function openNotesDrive() {
            const link = getNotesLink();
            window.open(link, '_blank');
            showToast('Opening Drive', 'Your notes folder is opening in Google Drive...');
        }

        function changeNotesLink() {
            document.getElementById('addModalTitle').textContent = 'Change Drive Link';
            document.getElementById('addModalContent').innerHTML = `
                <form onsubmit="saveNotesLink(event)">
                    <div class="form-group">
                        <label>Google Drive Folder Link</label>
                        <input type="url" id="newDriveLink" value="${getNotesLink()}" required placeholder="https://drive.google.com/drive/folders/...">
                    </div>
                    <p style="font-size: 12px; color: var(--text-dim); margin-bottom: 16px;">
                        Tip: Open Google Drive app, choose your folder, select Share, copy the link, and paste it here.
                    </p>
                    <button type="submit" class="btn-primary">Save Link</button>
                </form>
            `;
            document.getElementById('addModal').classList.add('active');
        }

        function saveNotesLink(e) {
            e.preventDefault();
            appData.notesLink = document.getElementById('newDriveLink').value;
            saveToStorage();
            closeAddModal();
            showToast('Link Updated', 'Your Google Drive notes link has been saved!');
        }

        // ==================== NOTIFICATIONS ====================
        // ==================== AUDIO FOR NOTIFICATIONS ====================
        // Create audio context for notification sounds
        let audioCtx = null;

        function initAudio() {
            if (!audioCtx) {
                audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
        }

        function playNotificationSound(type = 'default') {
            initAudio();
            if (!audioCtx) return;

            const oscillator = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(audioCtx.destination);

            if (type === 'urgent') {
                // Urgent pattern: fast beeping
                oscillator.frequency.setValueAtTime(880, audioCtx.currentTime);
                oscillator.frequency.setValueAtTime(1100, audioCtx.currentTime + 0.1);
                oscillator.frequency.setValueAtTime(880, audioCtx.currentTime + 0.2);
                oscillator.frequency.setValueAtTime(1100, audioCtx.currentTime + 0.3);
                gainNode.gain.setValueAtTime(0.8, audioCtx.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
                oscillator.start(audioCtx.currentTime);
                oscillator.stop(audioCtx.currentTime + 0.5);
            } else if (type === 'class') {
                // Class reminder: pleasant chime
                oscillator.frequency.setValueAtTime(523, audioCtx.currentTime); // C5
                oscillator.frequency.setValueAtTime(659, audioCtx.currentTime + 0.15); // E5
                oscillator.frequency.setValueAtTime(784, audioCtx.currentTime + 0.3); // G5
                gainNode.gain.setValueAtTime(0.6, audioCtx.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.8);
                oscillator.start(audioCtx.currentTime);
                oscillator.stop(audioCtx.currentTime + 0.8);
            } else {
                // Default notification sound
                oscillator.frequency.setValueAtTime(800, audioCtx.currentTime);
                oscillator.frequency.exponentialRampToValueAtTime(400, audioCtx.currentTime + 0.3);
                gainNode.gain.setValueAtTime(0.7, audioCtx.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
                oscillator.start(audioCtx.currentTime);
                oscillator.stop(audioCtx.currentTime + 0.4);
            }
        }

        function vibrateDevice(pattern) {
            if ('vibrate' in navigator) {
                navigator.vibrate(pattern);
            }
        }

        function urlBase64ToUint8Array(base64String) {
            const padding = '='.repeat((4 - base64String.length % 4) % 4);
            const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
            const rawData = atob(base64);
            return Uint8Array.from([...rawData].map(character => character.charCodeAt(0)));
        }

        function pushNotificationsSupported() {
            return canUseBackend() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
        }

        async function registerAppServiceWorker() {
            if (!('serviceWorker' in navigator)) return null;
            return navigator.serviceWorker.register(SERVICE_WORKER_URL);
        }

        async function subscribeToPushNotifications(showReadyToast = false) {
            if (!pushNotificationsSupported() || !appData.settings.notificationsEnabled) return false;

            try {
                const permission = Notification.permission === 'granted'
                    ? 'granted'
                    : await Notification.requestPermission();

                if (permission !== 'granted') return false;

                const registration = await registerAppServiceWorker();
                if (!registration) return false;

                const keyResponse = await fetch(PUSH_PUBLIC_KEY_URL, { cache: 'no-store' });
                if (!keyResponse.ok) throw new Error('Push backend is not ready');

                const { publicKey } = await keyResponse.json();
                let subscription = await registration.pushManager.getSubscription();

                if (!subscription) {
                    subscription = await registration.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: urlBase64ToUint8Array(publicKey)
                    });
                }

                const saveResponse = await fetch(PUSH_SUBSCRIBE_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ subscription })
                });

                if (!saveResponse.ok) throw new Error('Could not save push subscription');

                if (showReadyToast) {
                    showToast('Push Notifications Ready', 'Reminders can arrive when the app is closed.', 'class');
                }

                return true;
            } catch (error) {
                console.warn('Push subscription failed:', error);
                if (showReadyToast) {
                    showToast('Push Setup Needed', 'Install dependencies, host with HTTPS, and allow notifications.');
                }
                return false;
            }
        }

        async function unsubscribeFromPushNotifications() {
            if (!pushNotificationsSupported()) return;

            try {
                const registration = await navigator.serviceWorker.ready;
                const subscription = await registration.pushManager.getSubscription();
                if (!subscription) return;

                await fetch(PUSH_UNSUBSCRIBE_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ endpoint: subscription.endpoint })
                }).catch(() => {});

                await subscription.unsubscribe();
            } catch (error) {
                console.warn('Push unsubscribe failed:', error);
            }
        }

        function showToast(title, message, soundType = 'default') {
            // Play sound and vibrate
            playNotificationSound(soundType);
            vibrateDevice([200, 100, 200]);

            const container = document.getElementById('toastContainer');
            const toast = document.createElement('div');
            toast.className = 'toast';
            toast.innerHTML = `
                <div class="toast-title">${title}</div>
                <div class="toast-message">${message}</div>
            `;
            container.appendChild(toast);
            setTimeout(() => {
                toast.style.animation = 'toastSlide 0.5s reverse forwards';
                setTimeout(() => toast.remove(), 500);
            }, 4000);
        }

        function requestNotificationPermission() {
            if ('Notification' in window) {
                Notification.requestPermission().then(async permission => {
                    if (permission === 'granted') {
                        // Initialize audio on user interaction
                        initAudio();
                        showToast('Notifications Enabled', 'You\'ll get ringing reminders with sound!', 'class');
                        await subscribeToPushNotifications(true);
                    }
                });
            }
        }

        function checkNotifications() {
            if (!appData.settings.notificationsEnabled) return;

            const now = new Date();
            const currentTime = now.getHours() * 60 + now.getMinutes();

            // Check classes in 10 minutes
            const todayClasses = appData.timetable.filter(c => c.day === currentDay);
            todayClasses.forEach(cls => {
                const [h, m] = cls.startTime.split(':').map(Number);
                const classTime = h * 60 + m;
                const diff = classTime - currentTime;

                if (diff === 10) {
                    const msg = `Hey ${appData.profile.name || 'there'}, your ${cls.subject} class starts at ${cls.startTime} in ${cls.location}. Don't be late!`;

                    // Browser notification with sound
                    if ('Notification' in window && Notification.permission === 'granted') {
                        const notif = new Notification('Class Reminder', { 
                            body: msg,
                            icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 192 192'%3E%3Crect fill='%230a0a1a' width='192' height='192' rx='40'/%3E%3Ctext x='96' y='116' font-size='58' text-anchor='middle' fill='%2300d4ff' font-family='Arial'%3ESD%3C/text%3E%3C/svg%3E",
                            badge: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 192 192'%3E%3Crect fill='%230a0a1a' width='192' height='192' rx='40'/%3E%3Ctext x='96' y='116' font-size='58' text-anchor='middle' fill='%2300d4ff' font-family='Arial'%3ESD%3C/text%3E%3C/svg%3E",
                            tag: 'class-reminder-' + cls.id,
                            requireInteraction: true
                        });

                        // Play sound when notification shows
                        notif.onshow = () => {
                            playNotificationSound('class');
                            vibrateDevice([300, 150, 300, 150, 500]);
                        };
                    }

                    // Also show in-app toast with sound
                    showToast('Class Reminder', msg, 'class');
                }
            });

            // Check assignment deadlines
            appData.assignments.forEach(ass => {
                if (ass.status !== 'Pending') return;
                const deadline = new Date(ass.deadline);
                const diff = deadline - now;
                const hoursLeft = diff / (1000 * 60 * 60);

                if (hoursLeft > 0 && hoursLeft <= 24 && !ass.notified24h) {
                    ass.notified24h = true;
                    saveToStorage();

                    if ('Notification' in window && Notification.permission === 'granted') {
                        const notif = new Notification('Deadline Alert', {
                            body: `${ass.title} is due in less than 24 hours!`,
                            tag: 'deadline-24h-' + ass.id,
                            requireInteraction: true
                        });
                        notif.onshow = () => {
                            playNotificationSound('urgent');
                            vibrateDevice([500, 200, 500, 200, 500, 200, 1000]);
                        };
                    }

                    showToast('Deadline Alert', `${ass.title} is due in less than 24 hours!`, 'urgent');
                }
                if (hoursLeft > 0 && hoursLeft <= 3 && !ass.notified3h) {
                    ass.notified3h = true;
                    saveToStorage();

                    if ('Notification' in window && Notification.permission === 'granted') {
                        const notif = new Notification('Urgent!', {
                            body: `${ass.title} due in 3 hours!`,
                            tag: 'deadline-3h-' + ass.id,
                            requireInteraction: true
                        });
                        notif.onshow = () => {
                            playNotificationSound('urgent');
                            vibrateDevice([400, 100, 400, 100, 400, 100, 800]);
                        };
                    }

                    showToast('Urgent!', `${ass.title} due in 3 hours!`, 'urgent');
                }
                if (hoursLeft > 0 && hoursLeft <= 1 && !ass.notified1h) {
                    ass.notified1h = true;
                    saveToStorage();

                    if ('Notification' in window && Notification.permission === 'granted') {
                        const notif = new Notification('Final Hour!', {
                            body: `${ass.title} due in 1 hour! Submit now!`,
                            tag: 'deadline-1h-' + ass.id,
                            requireInteraction: true
                        });
                        notif.onshow = () => {
                            playNotificationSound('urgent');
                            vibrateDevice([200, 100, 200, 100, 200, 100, 200, 100, 1000]);
                        };
                    }

                    showToast('Final Hour!', `${ass.title} due in 1 hour! Submit now!`, 'urgent');
                }
            });
        }

        // ==================== SETTINGS ====================
        function toggleCloudSync() {
            appData.settings.cloudSyncEnabled = !appData.settings.cloudSyncEnabled;
            document.getElementById('cloudSyncToggle').classList.toggle('active');
            saveToStorage();

            if (appData.settings.cloudSyncEnabled) {
                saveToStorage();
                showToast('Cloud Sync', backendAvailable ? 'Backend sync is active.' : 'Backend sync will run when the server is available.');
            } else {
                showToast('Offline Mode', 'New changes will stay in this browser.');
            }
        }

        function toggleNotifications() {
            appData.settings.notificationsEnabled = !appData.settings.notificationsEnabled;
            document.getElementById('notifToggle').classList.toggle('active');
            saveToStorage();

            if (appData.settings.notificationsEnabled) {
                requestNotificationPermission();
            } else {
                unsubscribeFromPushNotifications();
                showToast('Notifications Off', 'You won\'t receive reminders.');
            }
        }

        function exportData() {
            const dataStr = JSON.stringify(appData, null, 2);
            const blob = new Blob([dataStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'student-dashboard-data.json';
            a.click();
            URL.revokeObjectURL(url);
            showToast('Export Complete', 'Your data has been downloaded!');
        }

        // ==================== ADD MENU ====================
        function showAddMenu() {
            const content = document.getElementById('addModalContent');
            document.getElementById('addModalTitle').textContent = 'Add New';
            content.innerHTML = `
                <div style="display: flex; flex-direction: column; gap: 12px;">
                    <button class="btn-primary" onclick="showAddAssignment()" style="text-align: left; padding: 16px;">
                        Add Assignment
                    </button>
                    <button class="btn-primary" onclick="showAddClass()" style="text-align: left; padding: 16px; background: linear-gradient(135deg, #ff6b6b, #ee5a24);">
                        Add Class
                    </button>
                    <button class="btn-primary" onclick="changeNotesLink()" style="text-align: left; padding: 16px; background: linear-gradient(135deg, #2ed573, #1dd1a1);">
                        Add Notes Link
                    </button>
                </div>
            `;
            document.getElementById('addModal').classList.add('active');
        }

        function closeAddModal() {
            document.getElementById('addModal').classList.remove('active');
        }

        function showAddAssignment() {
            document.getElementById('addModalTitle').textContent = 'Add Assignment';
            document.getElementById('addModalContent').innerHTML = `
                <form onsubmit="saveAssignment(event)">
                    <div class="form-group">
                        <label>Title</label>
                        <input type="text" id="assTitle" required placeholder="Assignment name">
                    </div>
                    <div class="form-group">
                        <label>Subject</label>
                        <input type="text" id="assSubject" required placeholder="Subject name">
                    </div>
                    <div class="form-group">
                        <label>Deadline</label>
                        <input type="datetime-local" id="assDeadline" required>
                    </div>
                    <div class="form-group">
                        <label>Priority</label>
                        <select id="assPriority" style="width: 100%; padding: 12px; background: var(--glass); border: 1px solid var(--glass-border); border-radius: 12px; color: var(--text);">
                            <option value="High">High</option>
                            <option value="Medium">Medium</option>
                            <option value="Low">Low</option>
                        </select>
                    </div>
                    <button type="submit" class="btn-primary">Add Assignment</button>
                </form>
            `;
            document.getElementById('addModal').classList.add('active');
        }

        function saveAssignment(e) {
            e.preventDefault();
            const assignment = {
                id: Date.now().toString(),
                title: document.getElementById('assTitle').value,
                subject: document.getElementById('assSubject').value,
                deadline: new Date(document.getElementById('assDeadline').value).toISOString(),
                priority: document.getElementById('assPriority').value,
                status: 'Pending'
            };
            appData.assignments.push(assignment);
            saveToStorage();
            closeAddModal();
            updateTimer();
            renderAssignments();
            showToast('Assignment Added', `${assignment.title} has been added!`);
        }

        function showAddClass() {
            document.getElementById('addModalTitle').textContent = 'Add Class';
            document.getElementById('addModalContent').innerHTML = `
                <form onsubmit="saveClass(event)">
                    <div class="form-group">
                        <label>Subject</label>
                        <input type="text" id="clsSubject" required>
                    </div>
                    <div class="form-group">
                        <label>Day</label>
                        <select id="clsDay" style="width: 100%; padding: 12px; background: var(--glass); border: 1px solid var(--glass-border); border-radius: 12px; color: var(--text);">
                            ${days.map(d => `<option value="${d}">${d}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Start Time</label>
                        <input type="time" id="clsStart" required>
                    </div>
                    <div class="form-group">
                        <label>End Time</label>
                        <input type="time" id="clsEnd" required>
                    </div>
                    <div class="form-group">
                        <label>Location</label>
                        <input type="text" id="clsLocation" placeholder="Room / Lab">
                    </div>
                    <div class="form-group">
                        <label>Instructor</label>
                        <input type="text" id="clsInstructor" placeholder="Professor name">
                    </div>
                    <button type="submit" class="btn-primary">Add Class</button>
                </form>
            `;
            document.getElementById('addModal').classList.add('active');
        }

        function saveClass(e) {
            e.preventDefault();
            const cls = {
                id: Date.now().toString(),
                subject: document.getElementById('clsSubject').value,
                day: document.getElementById('clsDay').value,
                startTime: document.getElementById('clsStart').value,
                endTime: document.getElementById('clsEnd').value,
                location: document.getElementById('clsLocation').value || 'TBD',
                instructor: document.getElementById('clsInstructor').value || 'TBD'
            };
            appData.timetable.push(cls);
            saveToStorage();
            closeAddModal();
            renderTimetable();
            updateNextClass();
            showToast('Class Added', `${cls.subject} on ${cls.day} added!`);
        }



        // ==================== NAVIGATION ====================
        function switchTab(tab) {
            currentTab = tab;
            const tabOrder = ['home', 'timetable', 'assignments', 'notes', 'profile'];
            document.querySelectorAll('.nav-item').forEach((el, i) => {
                el.classList.toggle('active', tabOrder[i] === tab);
            });

            // Show/hide sections based on tab
            const app = document.getElementById('app');
            const children = app.children;
            const show = el => {
                if (el) el.style.display = '';
            };
            const showSection = (title, extraCount = 1) => {
                const section = [...children].find(el => el.classList.contains('section-title') && el.textContent.includes(title));
                show(section);

                let next = section?.nextElementSibling;
                for (let i = 0; i < extraCount && next; i++) {
                    show(next);
                    next = next.nextElementSibling;
                }
            };

            if (tab === 'home') {
                for (let i = 0; i < children.length; i++) {
                    children[i].style.display = '';
                }
            } else if (tab === 'timetable') {
                for (let i = 0; i < children.length; i++) {
                    children[i].style.display = children[i].classList.contains('header') ? '' : 'none';
                }
                showSection('Timetable', 2);
            } else if (tab === 'assignments') {
                for (let i = 0; i < children.length; i++) {
                    children[i].style.display = children[i].classList.contains('header') ? '' : 'none';
                }
                show(document.getElementById('timerCard'));
                showSection('Assignments', 1);
            } else if (tab === 'notes') {
                for (let i = 0; i < children.length; i++) {
                    children[i].style.display = children[i].classList.contains('header') ? '' : 'none';
                }
                showSection('Notes', 2);
            } else if (tab === 'profile') {
                openProfile();
            }
        }

        // ==================== INIT ====================
        async function init() {
            await loadFromStorage();
            initBackground();
            initCustomCursor();
            registerAppServiceWorker().catch(() => {});
            updateHeader();
            updateSettingsControls();
            initDayTabs();
            renderTimetable();
            renderAssignments();
            updateNextClass();
            updateTimer();

            timerInterval = setInterval(updateTimer, 1000);
            notificationInterval = setInterval(checkNotifications, 60000); // Check every minute

            // Initial notification check
            setTimeout(checkNotifications, 2000);

            // Update next class every minute
            setInterval(updateNextClass, 60000);

            // Initialize audio context on first user interaction (required by browsers)
            const initAudioOnInteraction = () => {
                initAudio();
                document.removeEventListener('click', initAudioOnInteraction);
                document.removeEventListener('touchstart', initAudioOnInteraction);
            };
            document.addEventListener('click', initAudioOnInteraction);
            document.addEventListener('touchstart', initAudioOnInteraction);

            if (pushNotificationsSupported() && Notification.permission === 'granted' && appData.settings.notificationsEnabled) {
                subscribeToPushNotifications().catch(() => {});
            }

            showToast('Welcome!', 'Your Student Dashboard is ready!', 'class');
        }

        // Close modals on outside click
        document.querySelectorAll('.modal-overlay').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) modal.classList.remove('active');
            });
        });

        // Init on load
        window.addEventListener('DOMContentLoaded', init);


function toggleNextClassCard(){
    appData.settings.showNextClassCard = !appData.settings.showNextClassCard;
    saveToStorage();
    updateNextClassVisibility();
}

function updateNextClassVisibility(){
    const card = document.getElementById('nextClassCard');
    const toggle = document.getElementById('nextClassToggle');

    if(!card || !toggle) return;

    const enabled = appData.settings.showNextClassCard !== false;

    card.style.display = enabled ? 'block' : 'none';
    toggle.classList.toggle('active', enabled);
}
