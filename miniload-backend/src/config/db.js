import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env['SQL_HOST'];
const sqlUser = process.env['SQL_USER'];
const sqlPassword = process.env['SQL_PASSWORD'];
const sqlDbName = process.env['SQL_DB_NAME'];

if (!sqlHost || !sqlUser || !sqlPassword || !sqlDbName) {
  console.error(
    '❌ Missing Cloud SQL configuration (SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME).'
  );
}

// Structured pg.Pool (Object Method) connecting lazily over Cloud SQL Auth Proxy socket
const pool = new Pool({
  host: sqlHost,
  user: sqlUser,
  password: sqlPassword,
  database: sqlDbName,
  max: 10,
  connectionTimeoutMillis: 15000,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle SQL pool client:', err.message);
});

export default pool;