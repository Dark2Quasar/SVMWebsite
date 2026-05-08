require('dotenv').config();

const express = require('express');
const path = require('path');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const fs = require('fs');
const mammoth = require('mammoth');
const os = require('os');

const app = express();
// Start at 3000 by default, but allow using a higher default if 3000 is occupied in this environment
const PORT = process.env.PORT || 3002;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';
const UPLOAD_DIR = process.env.UPLOAD_DIR || 'uploads';
const MAIN_IMG_DIR = process.env.MAIN_IMG_DIR || 'mainpageImages';
const STAFF_IMG_DIR = 'Images/staffimages';
const SLIDESHOW_IMG_DIR = 'Images/slideshowimages';

// Create directories if they don't exist
try {
    if (!fs.existsSync(UPLOAD_DIR)) {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        console.log(`Created ${UPLOAD_DIR} directory`);
    }
    if (!fs.existsSync(MAIN_IMG_DIR)) {
        fs.mkdirSync(MAIN_IMG_DIR, { recursive: true });
        console.log(`Created ${MAIN_IMG_DIR} directory`);
    }
    if (!fs.existsSync(STAFF_IMG_DIR)) {
        fs.mkdirSync(STAFF_IMG_DIR, { recursive: true });
        console.log(`Created ${STAFF_IMG_DIR} directory`);
    }
    if (!fs.existsSync(SLIDESHOW_IMG_DIR)) {
        fs.mkdirSync(SLIDESHOW_IMG_DIR, { recursive: true });
        console.log(`Created ${SLIDESHOW_IMG_DIR} directory`);
    }
} catch (err) {
    console.error('Failed to create directories:', err.message);
}

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve specific static directories for uploads and images
app.use('/uploads', express.static(path.join(__dirname, UPLOAD_DIR)));
app.use('/mainpageImages', express.static(path.join(__dirname, MAIN_IMG_DIR)));
app.use('/Images/staffimages', express.static(path.join(__dirname, STAFF_IMG_DIR)));
app.use('/Images/slideshowimages', express.static(path.join(__dirname, SLIDESHOW_IMG_DIR)));

// Serve admin page redirect
app.get('/admin', (req, res) => res.redirect('/admin.html'));

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok',
        server: 'SVM Website',
        timestamp: new Date().toISOString(),
        nodeVersion: process.version,
        uptime: process.uptime(),
        memory: {
            used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB',
            total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024) + 'MB'
        }
    });
});

// API to list main page images

// File-based data store (temporary)
const DATA_DIR = path.join(__dirname, 'data');
try {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        console.log('Created data directory');
    }
} catch (err) {
    console.error('Failed to create data directory:', err.message);
}
const DATA_FILE = path.join(DATA_DIR, 'announcements.json');

function loadAnnouncements(){
    try{
        if(!fs.existsSync(DATA_FILE)) return [];
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        return JSON.parse(raw || '[]');
    }catch(e){ console.error('Load announcements failed', e); return []; }
}
function saveAnnouncements(announcements){
    try{ fs.writeFileSync(DATA_FILE, JSON.stringify(announcements, null, 2), 'utf8'); }
    catch(e){ console.error('Save announcements failed', e); }
}

let AnnouncementStore = loadAnnouncements();

// Seed announcements from uploads folder if store is empty
function seedFromUploads(){
    try{
        if(AnnouncementStore && AnnouncementStore.length > 0) return;
        const files = fs.readdirSync(UPLOAD_DIR);
        const toInsert = files.filter(f => !f.startsWith('.')).map(f => ({
            id: Date.now().toString() + Math.random().toString(36).slice(2,8),
            title: f.replace(/^[0-9\-]+-/, ''),
            filename: f,
            originalName: f,
            category: 'Uncategorized',
            fileType: path.extname(f).replace('.', ''),
            date: new Date().toISOString()
        }));
        if(toInsert.length){ AnnouncementStore = toInsert; saveAnnouncements(AnnouncementStore); }
        console.log('Seeded announcements from uploads');
    }catch(e){console.error('Seeding failed', e)}
}
seedFromUploads();

// Image store (JSON metadata) - kept under data/images.json
const IMAGES_FILE = path.join(DATA_DIR, 'images.json');
function loadImages(){
    try{ if(!fs.existsSync(IMAGES_FILE)) return []; const raw = fs.readFileSync(IMAGES_FILE,'utf8'); return JSON.parse(raw||'[]'); }
    catch(e){ console.error('load images failed', e); return []; }
}
function saveImages(list){ try{ fs.writeFileSync(IMAGES_FILE, JSON.stringify(list, null, 2), 'utf8'); }catch(e){ console.error('save images failed', e); } }
let ImageStore = loadImages();
function seedImagesFromDir(){ try{ if(ImageStore && ImageStore.length>0) return; const files = fs.readdirSync(MAIN_IMG_DIR).filter(f=> !f.startsWith('.')); const mapped = files.map(f=>({ id: Date.now().toString()+Math.random().toString(36).slice(2,8), filename: f, name: f, alt: f, date: new Date().toISOString() })); if(mapped.length){ ImageStore = mapped; saveImages(ImageStore);} }catch(e){ console.error('seed images failed', e) } }
seedImagesFromDir();

// Booklist store
const BOOKLIST_FILE = path.join(DATA_DIR, 'booklist.json');
function loadBooklist(){
    try{ if(!fs.existsSync(BOOKLIST_FILE)) return []; const raw = fs.readFileSync(BOOKLIST_FILE,'utf8'); return JSON.parse(raw||'[]'); }
    catch(e){ console.error('load booklist failed', e); return []; }
}
function saveBooklist(list){ try{ fs.writeFileSync(BOOKLIST_FILE, JSON.stringify(list, null, 2), 'utf8'); }catch(e){ console.error('save booklist failed', e); } }
let BooklistStore = loadBooklist();

// Staff store (teaching and non-teaching)
const STAFF_FILE = path.join(DATA_DIR, 'staff.json');
function loadStaff(){
    try{ if(!fs.existsSync(STAFF_FILE)) return []; const raw = fs.readFileSync(STAFF_FILE,'utf8'); return JSON.parse(raw||'[]'); }
    catch(e){ console.error('load staff failed', e); return []; }
}
function saveStaff(list){ try{ fs.writeFileSync(STAFF_FILE, JSON.stringify(list, null, 2), 'utf8'); }catch(e){ console.error('save staff failed', e); } }
let StaffStore = loadStaff();

// Public list of booklist
app.get('/api/booklist', (req, res) => {
    try{ res.json(BooklistStore || []); }
    catch(e){ res.status(500).json({ message: 'Cannot read booklist' }); }
});

// Admin: list booklist
app.get('/api/admin/booklist', authMiddleware, (req, res) => {
    try{ res.json(BooklistStore || []); }
    catch(e){ res.status(500).json({ message: 'Cannot read booklist' }); }
});

// Admin: add class
app.post('/api/admin/booklist', authMiddleware, (req, res) => {
    try{
        const { className } = req.body || {};
        if(!className) return res.status(400).json({ message: 'Class name required' });
        if(BooklistStore.find(c => c.name === className)) return res.status(400).json({ message: 'Class already exists' });
        BooklistStore.push({ name: className, subjects: [] });
        saveBooklist(BooklistStore);
        res.json({ message: 'Class added', booklist: BooklistStore });
    }catch(e){ res.status(500).json({ message: 'Add failed' }); }
});

// Admin: add subject to class
app.post('/api/admin/booklist/:className', authMiddleware, (req, res) => {
    try{
        const className = req.params.className;
        const { subjectName, stream } = req.body || {};
        if(!subjectName) return res.status(400).json({ message: 'Subject name required' });
        const classIdx = BooklistStore.findIndex(c => c.name === className);
        if(classIdx === -1) return res.status(404).json({ message: 'Class not found' });
        const classItem = BooklistStore[classIdx];
        if(!classItem.subjects) classItem.subjects = [];
        if(classItem.subjects.find(s => s.name === subjectName)) return res.status(400).json({ message: 'Subject already exists' });
        const newSubject = { name: subjectName, books: [] };
        if(stream) newSubject.stream = stream;
        classItem.subjects.push(newSubject);
        BooklistStore[classIdx] = classItem;
        saveBooklist(BooklistStore);
        res.json({ message: 'Subject added', booklist: BooklistStore });
    }catch(e){ res.status(500).json({ message: 'Add failed' }); }
});

// Admin: add book to subject
app.post('/api/admin/booklist/:className/:subjectName', authMiddleware, (req, res) => {
    try{
        const className = req.params.className;
        const subjectName = req.params.subjectName;
        const { type, title } = req.body || {};
        if(!type || !title) return res.status(400).json({ message: 'Type and title required' });
        const classIdx = BooklistStore.findIndex(c => c.name === className);
        if(classIdx === -1) return res.status(404).json({ message: 'Class not found' });
        const classItem = BooklistStore[classIdx];
        const subjIdx = classItem.subjects.findIndex(s => s.name === subjectName);
        if(subjIdx === -1) return res.status(404).json({ message: 'Subject not found' });
        if(!classItem.subjects[subjIdx].books) classItem.subjects[subjIdx].books = [];
        classItem.subjects[subjIdx].books.push({ type, title });
        BooklistStore[classIdx] = classItem;
        saveBooklist(BooklistStore);
        res.json({ message: 'Book added', booklist: BooklistStore });
    }catch(e){ res.status(500).json({ message: 'Add failed' }); }
});

// Admin: delete class
app.delete('/api/admin/booklist/:className', authMiddleware, (req, res) => {
    try{
        const className = req.params.className;
        const idx = BooklistStore.findIndex(c => c.name === className);
        if(idx === -1) return res.status(404).json({ message: 'Class not found' });
        BooklistStore.splice(idx, 1);
        saveBooklist(BooklistStore);
        res.json({ message: 'Class deleted', booklist: BooklistStore });
    }catch(e){ res.status(500).json({ message: 'Delete failed' }); }
});

// Admin: delete subject
app.delete('/api/admin/booklist/:className/:subjectName', authMiddleware, (req, res) => {
    try{
        const className = req.params.className;
        const subjectName = req.params.subjectName;
        const classIdx = BooklistStore.findIndex(c => c.name === className);
        if(classIdx === -1) return res.status(404).json({ message: 'Class not found' });
        const classItem = BooklistStore[classIdx];
        const subjIdx = classItem.subjects.findIndex(s => s.name === subjectName);
        if(subjIdx === -1) return res.status(404).json({ message: 'Subject not found' });
        classItem.subjects.splice(subjIdx, 1);
        BooklistStore[classIdx] = classItem;
        saveBooklist(BooklistStore);
        res.json({ message: 'Subject deleted', booklist: BooklistStore });
    }catch(e){ res.status(500).json({ message: 'Delete failed' }); }
});

// Admin: delete book
app.delete('/api/admin/booklist/:className/:subjectName/:bookTitle', authMiddleware, (req, res) => {
    try{
        const className = req.params.className;
        const subjectName = req.params.subjectName;
        const bookTitle = req.params.bookTitle;
        const classIdx = BooklistStore.findIndex(c => c.name === className);
        if(classIdx === -1) return res.status(404).json({ message: 'Class not found' });
        const classItem = BooklistStore[classIdx];
        const subjIdx = classItem.subjects.findIndex(s => s.name === subjectName);
        if(subjIdx === -1) return res.status(404).json({ message: 'Subject not found' });
        const bookIdx = classItem.subjects[subjIdx].books.findIndex(b => b.title === bookTitle);
        if(bookIdx === -1) return res.status(404).json({ message: 'Book not found' });
        classItem.subjects[subjIdx].books.splice(bookIdx, 1);
        BooklistStore[classIdx] = classItem;
        saveBooklist(BooklistStore);
        res.json({ message: 'Book deleted', booklist: BooklistStore });
    }catch(e){ res.status(500).json({ message: 'Delete failed' }); }
});

// Public list of mainpage images using metadata
app.get('/api/mainpage-images', (req, res) => {
    try{ const out = (ImageStore||[]).slice().map(i=>({ id:i.id, name:i.name, alt:i.alt, url:`/Images/slideshowimages/${encodeURIComponent(i.filename)}`})); res.json(out); }
    catch(e){ res.status(500).json({ message: 'Cannot read images' }); }
});

// Multer setup
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '-'))
});
const upload = multer({ storage });

// secondary storage for mainpage images
const imgStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, MAIN_IMG_DIR),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '-'))
});
const imgUpload = multer({ storage: imgStorage });

// storage for staff profile images
const staffImgStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, STAFF_IMG_DIR),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '-'))
});
const staffUpload = multer({ storage: staffImgStorage });

// storage for slideshow images
const slideshowImgStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, SLIDESHOW_IMG_DIR),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '-'))
});
const slideshowUpload = multer({ storage: slideshowImgStorage });

const allowedPreviewDirs = [UPLOAD_DIR, MAIN_IMG_DIR];

// Preview files (convert docx to HTML, return text for txt/md)
app.get('/api/preview', (req, res) => {
    try{
        const file = req.query.file || '';
        if(!file) return res.status(400).json({ message: 'Missing file' });
        // only allow previewing files from known public folders (paths start with /uploads/ or /mainpageImages/)
        if(!file.startsWith('/uploads/') && !file.startsWith('/mainpageImages/')) return res.status(400).json({ message: 'Invalid file path' });
        const safePath = path.join(__dirname, file.replace(/^\/+/, ''));
        if(!fs.existsSync(safePath)) return res.status(404).json({ message: 'Not found' });
        const ext = path.extname(safePath).replace('.', '').toLowerCase();
        if(ext === 'docx'){
            const buf = fs.readFileSync(safePath);
            mammoth.convertToHtml({buffer: buf}).then(result=>{
                res.json({ type: 'html', html: result.value });
            }).catch(e=>{ console.error('mammoth failed', e); res.status(500).json({ message: 'Preview failed' }); });
            return;
        }
        if(['txt','md','csv','json'].includes(ext)){
            const txt = fs.readFileSync(safePath,'utf8');
            return res.json({ type: 'text', content: txt });
        }
        return res.status(400).json({ message: 'Preview not supported for this file type' });
    }catch(e){ console.error(e); res.status(500).json({ message: 'Server error' }); }
});

// Simple auth middleware
function authMiddleware(req, res, next) {
    const auth = req.headers.authorization;
    if (!auth) return res.status(401).json({ message: 'Missing authorization' });
    const token = auth.replace('Bearer ', '');
    try {
        const payload = jwt.verify(token, JWT_SECRET);
        req.user = payload;
        next();
    } catch (err) {
        res.status(401).json({ message: 'Invalid token' });
    }
}

// Admin login route
app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body || {};
    if (username === ADMIN_USER && password === ADMIN_PASS) {
        const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: '8h' });
        return res.json({ token });
    }
    res.status(401).json({ message: 'Invalid credentials' });
});

// List announcements
app.get('/api/announcements', (req, res) => {
    try {
        console.log('[DEBUG] /api/announcements called, AnnouncementStore length:', AnnouncementStore ? AnnouncementStore.length : 0);
        const mapped = (AnnouncementStore || []).slice().sort((a,b) => new Date(b.date) - new Date(a.date)).map(n => ({
            id: n.id,
            title: n.title,
            date: n.date,
            url: `/uploads/${n.filename}`,
            category: n.category,
            fileType: n.fileType,
        }));
        console.log('[DEBUG] /api/announcements returning:', mapped.length, 'announcements');
        res.setHeader('Content-Type', 'application/json');
        res.json(mapped);
    } catch (err) { 
        console.error('[ERROR] /api/announcements error:', err);
        res.status(500).json({ message: 'Server error', error: err.message }) 
    }
});

// List announcements (admin)
app.get('/api/admin/announcements', authMiddleware, (req, res) => {
    try {
        const mapped = (AnnouncementStore || []).slice().sort((a,b) => new Date(b.date) - new Date(a.date)).map(n => ({
            id: n.id,
            title: n.title,
            date: n.date,
            url: `/uploads/${n.filename}`,
            category: n.category,
            fileType: n.fileType,
        }));
        res.json(mapped);
    } catch (err) { 
        res.status(500).json({ message: 'Server error', error: err.message }) 
    }
});

// Create announcement (admin)
app.post('/api/admin/announcements', authMiddleware, upload.single('file'), (req, res) => {
    try {
        const { title, category } = req.body;
        if (!req.file) return res.status(400).json({ message: 'File missing' });
        const fileType = path.extname(req.file.filename).replace('.', '');
        const newAnnouncement = {
            id: Date.now().toString() + Math.random().toString(36).slice(2,8),
            title: title || req.file.originalname,
            filename: req.file.filename,
            originalName: req.file.originalname,
            category,
            fileType,
            date: new Date().toISOString(),
        };
        AnnouncementStore.unshift(newAnnouncement);
        saveAnnouncements(AnnouncementStore);
        res.json({ message: 'Uploaded', announcement: newAnnouncement });
    } catch (err) { res.status(500).json({ message: 'Upload failed' }) }
});

// Update announcement (admin) - change title/category or replace file
app.put('/api/admin/announcements/:id', authMiddleware, upload.single('file'), (req, res) => {
    try{
        const id = req.params.id;
        const idx = AnnouncementStore.findIndex(n => n.id === id);
        if(idx === -1) return res.status(404).json({ message: 'Not found' });
        const announcement = AnnouncementStore[idx];
        const { title, category } = req.body || {};
        if(title) announcement.title = title;
        if(category) announcement.category = category;
        if(req.file){
            // replace file on disk
            const oldPath = path.join(__dirname, UPLOAD_DIR, announcement.filename);
            try{ fs.unlinkSync(oldPath); }catch(e){}
            announcement.filename = req.file.filename;
            announcement.originalName = req.file.originalname;
            announcement.fileType = path.extname(req.file.filename).replace('.', '');
        }
        announcement.date = new Date().toISOString();
        AnnouncementStore[idx] = announcement;
        saveAnnouncements(AnnouncementStore);
        res.json({ message: 'Updated', announcement });
    }catch(e){ res.status(500).json({ message: 'Update failed' }); }
});

// Basic delete announcement (admin)
app.delete('/api/admin/announcements/:id', authMiddleware, (req, res) => {
    try {
        const id = req.params.id;
        const idx = AnnouncementStore.findIndex(n => n.id === id);
        if (idx === -1) return res.status(404).json({ message: 'Not found' });
        const announcement = AnnouncementStore.splice(idx, 1)[0];
        saveAnnouncements(AnnouncementStore);
        const filePath = path.join(__dirname, UPLOAD_DIR, announcement.filename);
        fs.unlink(filePath, () => {});
        res.json({ message: 'Deleted' });
    } catch (err) { res.status(500).json({ message: 'Delete failed' }) }
});

// Admin: list raw upload files
app.get('/api/admin/uploads', authMiddleware, (req, res) => {
    try{
        const files = fs.readdirSync(UPLOAD_DIR).filter(f => !f.startsWith('.'))
            .map(f => {
                const stat = fs.statSync(path.join(UPLOAD_DIR, f));
                return { filename: f, size: stat.size, date: stat.mtime.toISOString(), url: `/uploads/${encodeURIComponent(f)}` };
            });
        res.json(files);
    }catch(e){ res.status(500).json({ message: 'Read uploads failed' }); }
});

// Admin: delete raw upload file (and associated notice if any)
app.delete('/api/admin/uploads/:filename', authMiddleware, (req, res) => {
    try{
        const filename = req.params.filename;
        const p = path.join(__dirname, UPLOAD_DIR, filename);
        if(fs.existsSync(p)) fs.unlinkSync(p);
        // remove any notices that reference this filename
        const origLen = NoticeStore.length;
        NoticeStore = NoticeStore.filter(n => n.filename !== filename);
        if(NoticeStore.length !== origLen) saveNotices(NoticeStore);
        res.json({ message: 'Deleted' });
    }catch(e){ res.status(500).json({ message: 'Delete failed' }); }
});

// Admin - list mainpage images
app.get('/api/admin/mainpage-images', authMiddleware, (req, res) => {
    res.json((ImageStore||[]).slice().map(i => ({ id: i.id, name: i.name, alt: i.alt, filename: i.filename, url: `/Images/slideshowimages/${encodeURIComponent(i.filename)}`})));
});

// Admin - upload mainpage image
app.post('/api/admin/mainpage-images', authMiddleware, slideshowUpload.single('file'), (req, res) => {
    try{
        if(!req.file) return res.status(400).json({ message: 'No file' });
        const { name, alt } = req.body || {};
        const newImg = { id: Date.now().toString()+Math.random().toString(36).slice(2,8), filename: req.file.filename, name: name || req.file.originalname, alt: alt || req.file.originalname, date: new Date().toISOString() };
        ImageStore.unshift(newImg); saveImages(ImageStore);
        res.json({ message: 'Uploaded', image: newImg });
    }catch(e){ res.status(500).json({ message: 'Upload failed' }); }
});

// Admin - update/replace mainpage image metadata or file
app.put('/api/admin/mainpage-images/:id', authMiddleware, slideshowUpload.single('file'), (req, res) => {
    try{
        const id = req.params.id; const idx = ImageStore.findIndex(i => i.id === id); if(idx === -1) return res.status(404).json({ message: 'Not found' });
        const { name, alt } = req.body || {};
        const img = ImageStore[idx];
        if(name) img.name = name; if(alt) img.alt = alt;
        if(req.file){ // replace file
            const oldPath = path.join(__dirname, SLIDESHOW_IMG_DIR, img.filename);
            try{ fs.unlinkSync(oldPath); }catch(e){}
            img.filename = req.file.filename;
        }
        img.date = new Date().toISOString(); ImageStore[idx] = img; saveImages(ImageStore);
        res.json({ message: 'Updated', image: img });
    }catch(e){ res.status(500).json({ message: 'Update failed' }); }
});

// Admin - delete mainpage image
app.delete('/api/admin/mainpage-images/:id', authMiddleware, (req, res) => {
    try{
        const id = req.params.id; const idx = ImageStore.findIndex(i=> i.id === id); if(idx === -1) return res.status(404).json({ message: 'Not found' });
        const img = ImageStore.splice(idx,1)[0]; saveImages(ImageStore);
        const p = path.join(__dirname, MAIN_IMG_DIR, img.filename);
        fs.unlink(p, ()=>{});
        res.json({ message: 'Deleted' });
    }catch(e){ res.status(500).json({ message: 'Delete failed' }); }
});

// Start server with a fallback in case the default port is in use
function startServer(port){
    const srv = app.listen(port, '0.0.0.0', () => {
        console.log('');
        console.log('╔════════════════════════════════════════════════════════╗');
        console.log('║     🎓 Saraswati Vidya Mandir - Website Server        ║');
        console.log('╚════════════════════════════════════════════════════════╝');
        console.log('');
        console.log(`✅ Server listening on port ${port}`);
        console.log(`📍 Listening on: 0.0.0.0:${port} (All network interfaces)`);
        console.log(`🌐 Access from this machine: http://127.0.0.1:${port}`);
        console.log(`🌐 Access from other machines: http://<your-server-ip>:${port}`);
        console.log('');
        console.log(`📁 Static files: ${path.join(__dirname)}`);
        console.log(`📤 Upload dir: ${path.resolve(UPLOAD_DIR)}`);
        console.log(`📸 Images dir: ${path.resolve(MAIN_IMG_DIR)}`);
        console.log(`🗂️  Data dir: ${path.resolve(DATA_DIR)}`);
        console.log('');
        console.log(`🔐 Admin user: ${ADMIN_USER}`);
        console.log(`🔑 JWT secret configured: ${JWT_SECRET !== 'dev-secret' ? 'Yes (Custom)' : 'No (Default)'}`);
        console.log('');
    });
    srv.on('error', (err) => {
        if (err && err.code === 'EADDRINUSE'){
            console.warn(`⚠️  Port ${port} is already in use, trying ${port+1}...`);
            startServer(port+1);
        } else {
            console.error('❌ Server error:', err);
            process.exit(1);
        }
    });
    
    // Handle graceful shutdown
    process.on('SIGTERM', () => {
        console.log('\n📛 SIGTERM received. Shutting down gracefully...');
        srv.close(() => {
            console.log('✅ Server closed');
            process.exit(0);
        });
    });
}

// Data files for admissions and fee payments
const ADMISSION_FILE = path.join(DATA_DIR, 'admissions.json');
const FEE_PAYMENT_FILE = path.join(DATA_DIR, 'fee_payments.json');
const FEE_STRUCTURE_FILE = path.join(DATA_DIR, 'fee_structures.json');

function loadAdmissions(){
    try{
        if(!fs.existsSync(ADMISSION_FILE)) return [];
        const raw = fs.readFileSync(ADMISSION_FILE, 'utf8');
        return JSON.parse(raw || '[]');
    }catch(e){ console.error('Load admissions failed', e); return []; }
}

function saveAdmissions(data){
    try{
        fs.writeFileSync(ADMISSION_FILE, JSON.stringify(data, null, 2));
    }catch(e){ console.error('Save admissions failed', e); }
}

function loadFeePayments(){
    try{
        if(!fs.existsSync(FEE_PAYMENT_FILE)) return [];
        const raw = fs.readFileSync(FEE_PAYMENT_FILE, 'utf8');
        return JSON.parse(raw || '[]');
    }catch(e){ console.error('Load fee payments failed', e); return []; }
}

function saveFeePayments(data){
    try{
        fs.writeFileSync(FEE_PAYMENT_FILE, JSON.stringify(data, null, 2));
    }catch(e){ console.error('Save fee payments failed', e); }
}

function loadFeeStructures(){
    try{
        if(!fs.existsSync(FEE_STRUCTURE_FILE)) return [];
        const raw = fs.readFileSync(FEE_STRUCTURE_FILE, 'utf8');
        return JSON.parse(raw || '[]');
    }catch(e){ console.error('Load fee structures failed', e); return []; }
}

function saveFeeStructures(data){
    try{
        fs.writeFileSync(FEE_STRUCTURE_FILE, JSON.stringify(data, null, 2));
    }catch(e){ console.error('Save fee structures failed', e); }
}

// Admission API endpoints
app.post('/api/admission', (req, res) => {
    try {
        const { studentName, dateOfBirth, gender, applyingClass, parentName, parentEmail, parentPhone, parentAddress, previousSchool, lastClassPercentage } = req.body;

        if (!studentName || !parentEmail || !applyingClass) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const admissions = loadAdmissions();
        const admission = {
            id: Date.now(),
            timestamp: new Date().toISOString(),
            studentName,
            dateOfBirth,
            gender,
            applyingClass,
            parentName,
            parentEmail,
            parentPhone,
            parentAddress,
            previousSchool,
            lastClassPercentage,
            status: 'Pending'
        };

        admissions.push(admission);
        saveAdmissions(admissions);

        // TODO: Send email to parentEmail with confirmation
        res.json({ success: true, id: admission.id, message: 'Application submitted successfully' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/admin/admissions', authMiddleware, (req, res) => {
    try {
        const admissions = loadAdmissions();
        res.json({ admissions });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.patch('/api/admin/admissions/:id', authMiddleware, (req, res) => {
    try {
        const { id } = req.params;
        const { status, replyMessage } = req.body;

        const admissions = loadAdmissions();
        const admission = admissions.find(a => a.id == id);

        if (!admission) {
            return res.status(404).json({ error: 'Admission not found' });
        }

        admission.status = status;
        if (replyMessage) {
            admission.lastReply = {
                message: replyMessage,
                timestamp: new Date().toISOString(),
                replyToStatus: status
            };
            // TODO: Send email to admission.parentEmail with replyMessage
            console.log(`Email would be sent to ${admission.parentEmail}:\n${replyMessage}`);
        }
        saveAdmissions(admissions);

        res.json({ success: true, message: 'Status updated and reply sent' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Fee Payment API endpoints
app.post('/api/fee-payment', (req, res) => {
    try {
        const { studentClass, studentRoll, studentName, feeType, feeMonth, parentEmail, parentPhone } = req.body;

        if (!studentRoll || !studentName || !feeType || !feeMonth) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const payments = loadFeePayments();
        const payment = {
            id: Date.now(),
            timestamp: new Date().toISOString(),
            studentClass,
            studentRoll,
            studentName,
            feeType,
            feeMonth,
            parentEmail,
            parentPhone,
            status: 'Pending',
            paymentMethod: null,
            transactionId: null
        };

        payments.push(payment);
        saveFeePayments(payments);

        // TODO: Integrate with payment gateway (Razorpay, PayU, etc.)
        res.json({ success: true, id: payment.id, message: 'Payment initiated' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/payment-history', (req, res) => {
    try {
        const { roll } = req.query;
        const payments = loadFeePayments();
        
        const studentPayments = roll ? payments.filter(p => p.studentRoll == roll) : payments;
        
        const formattedPayments = studentPayments.map(p => ({
            ...p,
            date: new Date(p.timestamp).toLocaleDateString(),
            class: p.studentClass
        }));

        res.json({ payments: formattedPayments });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/admin/fee-payments', authMiddleware, (req, res) => {
    try {
        const payments = loadFeePayments();
        res.json({ payments });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.patch('/api/admin/fee-payments/:id', authMiddleware, (req, res) => {
    try {
        const { id } = req.params;
        const { status, transactionId, paymentMethod } = req.body;

        const payments = loadFeePayments();
        const payment = payments.find(p => p.id == id);

        if (!payment) {
            return res.status(404).json({ error: 'Payment not found' });
        }

        if (status) payment.status = status;
        if (transactionId) payment.transactionId = transactionId;
        if (paymentMethod) payment.paymentMethod = paymentMethod;

        saveFeePayments(payments);

        res.json({ success: true, message: 'Payment updated' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Fee Structure API endpoints
app.get('/api/fee-structures', (req, res) => {
    try {
        const structures = loadFeeStructures();
        res.json(structures);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/fee-structures/:id', (req, res) => {
    try {
        const { id } = req.params;
        const structures = loadFeeStructures();
        const structure = structures.find(s => s.id == id);
        if (!structure) {
            return res.status(404).json({ error: 'Fee structure not found' });
        }
        res.json(structure);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/admin/fee-structures', authMiddleware, (req, res) => {
    try {
        const { className, tuition, development, sports, transport, exam, annual } = req.body;

        if (!className || tuition === undefined) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const structures = loadFeeStructures();
        
        // Check if class already exists
        if (structures.find(s => s.className === className)) {
            return res.status(400).json({ error: 'Fee structure for this class already exists' });
        }

        const newStructure = {
            id: Date.now(),
            className,
            tuition: parseInt(tuition),
            development: parseInt(development) || 0,
            sports: parseInt(sports) || 0,
            transport: parseInt(transport) || 0,
            exam: parseInt(exam) || 0,
            annual: parseInt(annual) || 0
        };

        structures.push(newStructure);
        saveFeeStructures(structures);

        res.json({ success: true, structure: newStructure });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/admin/fee-structures/:id', authMiddleware, (req, res) => {
    try {
        const { id } = req.params;
        const { className, tuition, development, sports, transport, exam, annual } = req.body;

        const structures = loadFeeStructures();
        const structure = structures.find(s => s.id == id);

        if (!structure) {
            return res.status(404).json({ error: 'Fee structure not found' });
        }

        structure.className = className;
        structure.tuition = parseInt(tuition);
        structure.development = parseInt(development) || 0;
        structure.sports = parseInt(sports) || 0;
        structure.transport = parseInt(transport) || 0;
        structure.exam = parseInt(exam) || 0;
        structure.annual = parseInt(annual) || 0;

        saveFeeStructures(structures);

        res.json({ success: true, structure });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/admin/fee-structures/:id', authMiddleware, (req, res) => {
    try {
        const { id } = req.params;
        const structures = loadFeeStructures();
        const index = structures.findIndex(s => s.id == id);

        if (index === -1) {
            return res.status(404).json({ error: 'Fee structure not found' });
        }

        structures.splice(index, 1);
        saveFeeStructures(structures);

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Staff Management APIs
app.get('/api/admin/staff', authMiddleware, (req, res) => {
    try {
        const staff = loadStaff();
        res.json(staff);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/admin/staff', authMiddleware, staffUpload.single('photo'), (req, res) => {
    try {
        const { name, category, department, position, qualifications, contact, email } = req.body;
        if (!name || !category || !position) {
            return res.status(400).json({ error: 'Name, category, and position are required' });
        }
        
        const staff = loadStaff();
        const photoUrl = req.file ? `/Images/staffimages/${req.file.filename}` : null;
        
        const newStaff = {
            id: Date.now().toString() + Math.random().toString(36).slice(2, 8),
            name,
            category,
            department: category === 'teaching' ? department : null,
            position,
            qualifications,
            contact,
            email,
            photoUrl,
            date: new Date().toISOString()
        };
        
        staff.push(newStaff);
        saveStaff(staff);
        
        res.status(201).json(newStaff);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/admin/staff/:id', authMiddleware, staffUpload.single('photo'), (req, res) => {
    try {
        const { id } = req.params;
        const { name, category, department, position, qualifications, contact, email } = req.body;
        
        const staff = loadStaff();
        const index = staff.findIndex(s => s.id === id);
        
        if (index === -1) {
            return res.status(404).json({ error: 'Staff member not found' });
        }
        
        staff[index] = {
            ...staff[index],
            name: name || staff[index].name,
            category: category || staff[index].category,
            department: category === 'teaching' ? (department || staff[index].department) : null,
            position: position || staff[index].position,
            qualifications: qualifications || staff[index].qualifications,
            contact: contact || staff[index].contact,
            email: email || staff[index].email,
            photoUrl: req.file ? `/Images/staffimages/${req.file.filename}` : staff[index].photoUrl
        };
        
        saveStaff(staff);
        res.json(staff[index]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/admin/staff/:id', authMiddleware, (req, res) => {
    try {
        const { id } = req.params;
        const staff = loadStaff();
        const index = staff.findIndex(s => s.id === id);
        
        if (index === -1) {
            return res.status(404).json({ error: 'Staff member not found' });
        }
        
        staff.splice(index, 1);
        saveStaff(staff);
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Public endpoint to get all staff
app.get('/api/staff', (req, res) => {
    try {
        const staff = loadStaff();
        res.json(staff);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Mandatory Disclosure store
const MANDATORY_DISCLOSURES_FILE = path.join(DATA_DIR, 'mandatory-disclosures.json');
function loadMandatoryDisclosures(){
    try{ if(!fs.existsSync(MANDATORY_DISCLOSURES_FILE)) return []; const raw = fs.readFileSync(MANDATORY_DISCLOSURES_FILE,'utf8'); return JSON.parse(raw||'[]'); }
    catch(e){ console.error('load mandatory disclosures failed', e); return []; }
}
function saveMandatoryDisclosures(list){ try{ fs.writeFileSync(MANDATORY_DISCLOSURES_FILE, JSON.stringify(list, null, 2), 'utf8'); }catch(e){ console.error('save mandatory disclosures failed', e); } }

// Public list of mandatory disclosures
app.get('/api/mandatory-disclosures', (req, res) => {
    try{ res.json(loadMandatoryDisclosures() || []); }
    catch(e){ res.status(500).json({ message: 'Cannot read disclosures' }); }
});

// Admin: list mandatory disclosures
app.get('/api/admin/mandatory-disclosures', authMiddleware, (req, res) => {
    try{ res.json(loadMandatoryDisclosures() || []); }
    catch(e){ res.status(500).json({ message: 'Cannot read disclosures' }); }
});

// Admin: add mandatory disclosure
app.post('/api/admin/mandatory-disclosures', authMiddleware, (req, res) => {
    try{
        const { title, description, fileUrl, fileName } = req.body || {};
        if(!title) return res.status(400).json({ message: 'Title required' });
        
        const disclosures = loadMandatoryDisclosures();
        const newDisclosure = {
            id: Date.now().toString(),
            title,
            description: description || '',
            fileUrl: fileUrl || '',
            fileName: fileName || '',
            createdAt: new Date().toISOString()
        };
        
        disclosures.push(newDisclosure);
        saveMandatoryDisclosures(disclosures);
        res.status(201).json(newDisclosure);
    }catch(e){ res.status(500).json({ message: 'Add failed' }); }
});

// Admin: delete mandatory disclosure
app.delete('/api/admin/mandatory-disclosures/:id', authMiddleware, (req, res) => {
    try{
        const { id } = req.params;
        let disclosures = loadMandatoryDisclosures();
        const index = disclosures.findIndex(d => d.id === id);
        
        if(index === -1) return res.status(404).json({ message: 'Disclosure not found' });
        
        disclosures.splice(index, 1);
        saveMandatoryDisclosures(disclosures);
        res.json({ message: 'Disclosure deleted' });
    }catch(e){ res.status(500).json({ message: 'Delete failed' }); }
});

// Upload disclosure file
const disclosureStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => cb(null, 'disclosure-' + Date.now() + '-' + file.originalname.replace(/\s+/g, '-'))
});
const disclosureUpload = multer({ storage: disclosureStorage });

app.post('/api/upload-disclosure', authMiddleware, disclosureUpload.single('file'), (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
        const fileUrl = `/uploads/${req.file.filename}`;
        res.json({ fileUrl, fileName: req.file.originalname });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Helper function to get local IP addresses
function getLocalIPs() {
    const interfaces = os.networkInterfaces();
    const ips = [];
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                ips.push(iface.address);
            }
        }
    }
    return ips;
}

// Serve static frontend files (index.html, style.css, script.js, etc.) - AFTER all API routes
// This must come before error handlers so 404 on static files returns proper JSON error
app.use(express.static(path.join(__dirname)));

// Global error handler middleware - must be last
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ message: 'Internal server error', error: err.message });
});

// 404 handler - must be after all routes
app.use((req, res) => {
    console.warn(`404 - Route not found: ${req.method} ${req.path}`);
    res.status(404).json({ message: 'Route not found' });
});

// Enhance startServer to show IP addresses
const originalStartServer = startServer;
function enhancedStartServer(port) {
    originalStartServer(port);
    
    // Schedule IP display after server starts
    setTimeout(() => {
        const localIPs = getLocalIPs();
        if (localIPs.length > 0) {
            console.log('💡 Access URLs from other machines:');
            for (const ip of localIPs) {
                console.log(`   🌐 http://${ip}:${port}`);
            }
            console.log('');
        }
    }, 500);
}

startServer(PORT);
