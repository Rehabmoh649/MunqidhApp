import express from 'express';
import cors from 'cors';
import pkg from 'pg';
const { Pool } = pkg;

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:@localhost:5432/muniqh_local'
});

pool.connect()
  .then(() => console.log('Connected to local PostgreSQL database successfully!'))
  .catch(err => console.error('Database connection error:', err.stack));

// إنشاء الجداول الأساسية تلقائياً عند التشغيل
const initDb = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS emr_patient_records (
        id SERIAL PRIMARY KEY,
        patient_id VARCHAR(255) UNIQUE NOT NULL,
        full_name VARCHAR(255) NOT NULL,
        dob DATE,
        blood_type VARCHAR(10),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS emr_staff_profiles (
        id SERIAL PRIMARY KEY,
        staff_id VARCHAR(255) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        role VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS emr_audit_log (
        id SERIAL PRIMARY KEY,
        action VARCHAR(255),
        details TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Database tables verified/created successfully!');
  } catch (err) {
    console.error('Error creating tables:', err);
  }
};

initDb();

// Endpoints للأمثلة
app.get('/api/patients', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM emr_patient_records');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/patients', async (req, res) => {
  try {
    const { patient_id, full_name, dob, blood_type } = req.body;
    const result = await pool.query(
      'INSERT INTO emr_patient_records (patient_id, full_name, dob, blood_type) VALUES ($1, $2, $3, $4) RETURNING *',
      [patient_id, full_name, dob, blood_type]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

app.get('/api/profiles/:munqidhId', async (req, res) => {
  try {
    const { munqidhId }  = req.params;
    const result = await pool.query('SELECT * FROM munqidh_profiles WHERE munqidh_id = $1', [munqidhId]);
    res.json(result.rows[0] || null);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});