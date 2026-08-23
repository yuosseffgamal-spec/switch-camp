const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// تقديم ملفات مجلد public
app.use(express.static(path.join(__dirname, 'public')));

// مسارات مباشرة لفتح صفحات HTML
app.get('/scout.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'scout.html'));
});

app.get('/leader.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'leader.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'scout.html'));
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// اختبار السيرفر
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Switch Camp Server is running!' });
});

// 1. تسجيل الدخول
app.post('/api/login', async (req, res) => {
  const { phone_number } = req.body;
  try {
    const result = await pool.query(
      'SELECT users.*, groups.group_name FROM users LEFT JOIN groups ON users.group_id = groups.id WHERE phone_number = $1',
      [phone_number]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'رقم الهاتف غير مسجل في المعسكر' });
    }
    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 2. مسح QR Code
app.post('/api/qr/scan', async (req, res) => {
  const { scout_id, lecture_code } = req.body;
  try {
    await pool.query(
      'INSERT INTO qr_scans (scout_id, lecture_code) VALUES ($1, $2)',
      [scout_id, lecture_code]
    );
    await pool.query('UPDATE users SET points = points + 5 WHERE id = $1', [scout_id]);
    res.json({ success: true, message: 'تم تسجيل الحضور وإضافة 5 نقاط بنجاح!' });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ success: false, message: 'تم تسجيل حضور هذه الفعالية من قبل!' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// 3. جلب جدول المعسكر
app.get('/api/schedule', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM schedule ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// إضافة فقرة للجدول (القائد)
app.post('/api/schedule/add', async (req, res) => {
  const { day_name, event_time, event_description } = req.body;
  try {
    await pool.query(
      'INSERT INTO schedule (day_name, event_time, event_description) VALUES ($1, $2, $3)',
      [day_name, event_time, event_description]
    );
    res.json({ success: true, message: 'تمت إضافة الفقرة للجدول بنجاح!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 4. جلب الترتيب والنقاط
app.get('/api/points/leaderboard', async (req, res) => {
  try {
    const groups = await pool.query('SELECT * FROM groups ORDER BY total_points DESC');
    const scouts = await pool.query(`
      SELECT users.id, users.full_name, users.points, users.rank_title, groups.group_name 
      FROM users 
      LEFT JOIN groups ON users.group_id = groups.id 
      WHERE users.role = 'scout' 
      ORDER BY users.points DESC
    `);
    res.json({ groups: groups.rows, scouts: scouts.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// تعديل النقاط (القائد)
app.post('/api/leader/update-points', async (req, res) => {
  const { target_type, target_id, points_change } = req.body;
  try {
    if (target_type === 'group') {
      await pool.query('UPDATE groups SET total_points = total_points + $1 WHERE id = $2', [points_change, target_id]);
    } else {
      await pool.query('UPDATE users SET points = points + $1 WHERE id = $2', [points_change, target_id]);
    }
    res.json({ success: true, message: 'تم تحديث النقاط بنجاح!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 5. المهام الكشفية
app.get('/api/tasks', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM tasks ORDER BY id DESC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tasks/add', async (req, res) => {
  const { title, description } = req.body;
  try {
    await pool.query('INSERT INTO tasks (title, description) VALUES ($1, $2)', [title, description]);
    res.json({ success: true, message: 'تم إدراج المهمة بنجاح!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/scout/submit', async (req, res) => {
  const { scout_id, task_id, answer_text } = req.body;
  try {
    await pool.query(
      'INSERT INTO submissions (scout_id, task_id, answer_text) VALUES ($1, $2, $3)',
      [scout_id, task_id, answer_text]
    );
    res.json({ success: true, message: 'تم إرسال المهمة بنجاح!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 6. سجل الأفراد (القائد)
app.get('/api/leader/all-groups', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT users.*, groups.group_name 
      FROM users 
      LEFT JOIN groups ON users.group_id = groups.id 
      ORDER BY users.id ASC
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});