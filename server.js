const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Database connection
const db = mysql.createPool({
  host: process.env.MYSQL_HOST,
  port: process.env.MYSQL_PORT || 3306,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  waitForConnections: true,
  connectionLimit: 10
});

// Test koneksi database
const testDB = async () => {
  try {
    await db.execute('SELECT 1');
    console.log('✅ Database connected!');
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
  }
};
testDB();

// ==================== ROUTES ====================

// 1. Home endpoint
app.get('/', (req, res) => {
  res.json({ 
    message: '🎓 API Nilai berhasil berjalan!',
    endpoints: [
      'GET / - Info API',
      'POST /create-table - Buat tabel nilai',
      'GET /nilai - Lihat semua nilai',
      'POST /nilai - Tambah nilai baru',
      'PUT /nilai/:id - Update nilai',
      'DELETE /nilai/:id - Hapus nilai'
    ]
  });
});

// 2. Buat tabel nilai
app.post('/create-table', async (req, res) => {
  try {
    const createTable = `
      CREATE TABLE IF NOT EXISTS nilai (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nama VARCHAR(100) NOT NULL,
        nilai INT NOT NULL,
        grade VARCHAR(2),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;
    
    await db.execute(createTable);
    res.json({ 
      success: true, 
      message: '✅ Tabel nilai berhasil dibuat!' 
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// 3. Ambil semua nilai (GET)
app.get('/nilai', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT id, nama, nilai, grade, 
             DATE_FORMAT(created_at, '%d-%m-%Y %H:%i') as tanggal
      FROM nilai 
      ORDER BY created_at DESC
    `);
    
    res.json({
      success: true,
      total: rows.length,
      data: rows
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// 4. Tambah nilai baru (POST)
app.post('/nilai', async (req, res) => {
  try {
    const { nama, nilai } = req.body;
    
    // Validasi input
    if (!nama || nilai === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Nama dan nilai wajib diisi!'
      });
    }
    
    if (nilai < 0 || nilai > 100) {
      return res.status(400).json({
        success: false,
        message: 'Nilai harus antara 0-100!'
      });
    }
    
    // Tentukan grade
    let grade = 'F';
    if (nilai >= 85) grade = 'A';
    else if (nilai >= 70) grade = 'B';
    else if (nilai >= 60) grade = 'C';
    else if (nilai >= 50) grade = 'D';
    
    // Insert ke database
    const [result] = await db.execute(
      'INSERT INTO nilai (nama, nilai, grade) VALUES (?, ?, ?, ?)',
      [nama, nilai, grade]
    );
    
    // Ambil data yang baru ditambah
    const [newData] = await db.execute(
      'SELECT * FROM nilai WHERE id = ?',
      [result.insertId]
    );
    
    res.status(201).json({
      success: true,
      message: '✅ Nilai berhasil ditambahkan!',
      data: newData[0]
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// 5. Update nilai (PUT)
app.put('/nilai/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { nama, nilai } = req.body;
    
    // Cek apakah data exist
    const [existing] = await db.execute('SELECT * FROM nilai WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Data nilai tidak ditemukan!'
      });
    }
    
    // Validasi nilai jika ada
    if (nilai !== undefined && (nilai < 0 || nilai > 100)) {
      return res.status(400).json({
        success: false,
        message: 'Nilai harus antara 0-100!'
      });
    }
    
    // Gunakan data lama jika tidak ada input baru
    const newNama = nama || existing[0].nama;
    const newNilai = nilai !== undefined ? nilai : existing[0].nilai;
    
    // Hitung ulang grade
    let grade = 'F';
    if (newNilai >= 85) grade = 'A';
    else if (newNilai >= 70) grade = 'B';
    else if (newNilai >= 60) grade = 'C';
    else if (newNilai >= 50) grade = 'D';
    
    // Update database
    await db.execute(
      'UPDATE nilai SET nama = ?, nilai = ?, grade = ? WHERE id = ?',
      [newNama, newNilai, grade, id]
    );
    
    // Ambil data yang sudah diupdate
    const [updated] = await db.execute('SELECT * FROM nilai WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: '✅ Nilai berhasil diupdate!',
      data: updated[0]
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// 6. Hapus nilai (DELETE)
app.delete('/nilai/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Cek apakah data exist
    const [existing] = await db.execute('SELECT * FROM nilai WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Data nilai tidak ditemukan!'
      });
    }
    
    // Hapus data
    await db.execute('DELETE FROM nilai WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: '✅ Nilai berhasil dihapus!',
      deleted_data: existing[0]
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ 
    success: false,
    message: 'Endpoint tidak ditemukan!' 
  });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server berjalan di port ${PORT}`);
});