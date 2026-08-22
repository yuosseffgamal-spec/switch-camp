const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// الصفحة الرئيسية لتأكيد عمل السيرفر
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Switch Camp Server is running!' });
});

// 1. تسجيل الدخول بالهاتف
app.post('/api/login', async (req, res) => {
  const { phone_number } = req.body;
  try {
    const result = await pool.query(
      'SELECT users.*, groups.group_name FROM users LEFT JOIN groups ON users.group_id = groups.id WHERE phone_number = $1',
      [phone_number]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'رقم الهاتف غير مسجل في المعسكر' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. جلب جدول المعسكر
app.get('/api/schedule', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM schedule ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. جلب ترتيب الطلائع والنقاط
app.get('/api/leaderboard', async (req, res) => {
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

// 4. مسح QR Code للمحاضرات
app.post('/api/scan-qr', async (req, res) => {
  const { scout_id, lecture_code } = req.body;
  try {
    await pool.query(
      'INSERT INTO qr_scans (scout_id, lecture_code) VALUES ($1, $2)',
      [scout_id, lecture_code]
    );
    // إضافة 5 نقاط للكشاف للحضور
    await pool.query('UPDATE users SET points = points + 5 WHERE id = $1', [scout_id]);
    res.json({ message: 'تم تسجيل الحضور وإضافة 5 نقاط بنجاح!' });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'تم تسجيل حضور هذه المحاضرة من قبل!' });
    }
    res.status(500).json({ error: err.message });
  }
});

// 5. إضافة نقاط لطليعة أو كشاف (خاص بالقادة)
app.post('/api/leader/add-points', async (req, res) => {
  const { target_type, target_id, points } = req.body; // target_type: 'group' or 'scout'
  try {
    if (target_type === 'group') {
      await pool.query('UPDATE groups SET total_points = total_points + $1 WHERE id = $2', [points, target_id]);
    } else {
      await pool.query('UPDATE users SET points = points + $1 WHERE id = $2', [points, target_id]);
    }
    res.json({ message: 'تم تحديث النقاط بنجاح!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});