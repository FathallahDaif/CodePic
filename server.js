const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(express.static('public'));

// إنشاء قاعدة البيانات
const db = new sqlite3.Database('./codepic.db', (err) => {
    if (err) console.error(err.message);
    else console.log('✅ Connected to CodePic Database.');
});

// الجدول الجديد (فيه: expiration, self_destruct, allow_download)
db.run(`CREATE TABLE IF NOT EXISTS secrets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT UNIQUE,
    image_data TEXT,
    password_hash TEXT,
    has_password INTEGER,
    max_views INTEGER DEFAULT 0,
    current_views INTEGER DEFAULT 0,
    expires_at INTEGER,
    allow_download INTEGER DEFAULT 1
)`);

function generateToken(length) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) result += chars.charAt(Math.floor(Math.random() * chars.length));
    return result;
}

// --- APIs ---

// 1. تشفير
app.post('/api/encrypt', (req, res) => {
    const { image_data, password, one_time_view, expiration_minutes, allow_download } = req.body;
    const token = generateToken(30);
    const hasPassword = password ? 1 : 0;
    
    let expiresAt = null;
    if (expiration_minutes > 0) {
        expiresAt = Date.now() + (expiration_minutes * 60 * 1000);
    }
    const maxViews = one_time_view ? 1 : 0;
    const allowDownloadVal = allow_download ? 1 : 0;

    const sql = `INSERT INTO secrets (token, image_data, password_hash, has_password, max_views, current_views, expires_at, allow_download) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.run(sql, [token, image_data, password, hasPassword, maxViews, 0, expiresAt, allowDownloadVal], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, token: token });
    });
});

// 2. فحص الكود
app.post('/api/get-image', (req, res) => {
    const { token } = req.body;
    const sql = `SELECT has_password, max_views, expires_at FROM secrets WHERE token = ?`;
    
    db.get(sql, [token], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.json({ found: false, message: "Invalid Token!" });

        if (row.expires_at && Date.now() > row.expires_at) {
            db.run(`DELETE FROM secrets WHERE token = ?`, [token]);
            return res.json({ found: false, message: "This token has expired." });
        }

        res.json({ found: true, has_password: row.has_password === 1 });
    });
});

// 3. فك التشفير
app.post('/api/unlock', (req, res) => {
    const { token, password } = req.body;
    
    const sql = `SELECT image_data, password_hash, has_password, max_views, current_views, allow_download FROM secrets WHERE token = ?`;
    
    db.get(sql, [token], (err, row) => {
        if (err || !row) return res.status(500).json({ error: "Error" });

        if (row.has_password === 1 && row.password_hash !== password) {
            return res.json({ success: false, message: "Incorrect Password!" });
        }

        const newViews = row.current_views + 1;
        // حذف إذا كان تدمير ذاتي
        if (row.max_views > 0 && newViews >= row.max_views) {
            db.run(`DELETE FROM secrets WHERE token = ?`, [token]);
        } else {
            db.run(`UPDATE secrets SET current_views = ? WHERE token = ?`, [newViews, token]);
        }

        res.json({ 
            success: true, 
            image: row.image_data, 
            allow_download: row.allow_download === 1 
        });
    });
});

app.listen(PORT, () => {
    console.log(`🚀 CodePic Running on http://localhost:${PORT}`);
});