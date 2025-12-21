// 入口文件（仅修改静态资源配置行）
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise'); 
require('dotenv').config();

// 数据库连接池（原有代码不变）
const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: '871125',
  database: process.env.DB_NAME || 'bus_ticket_db',
  port: 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// 测试数据库连接（原有代码不变）
db.getConnection()
  .then(conn => {
    console.log('数据库连接成功！');
    conn.release();
  })
  .catch(err => {
    console.error('数据库连接失败：', err);
    process.exit(1);
  });

module.exports = { db };

const app = express();
const PORT = process.env.PORT || 3000;

// 跨域配置（原有代码不变）
app.use(cors({
  origin: '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// ========== 新增：托管后端public目录（导出文件所在目录） ==========
app.use(express.static(require('path').join(__dirname, 'public')));
// ========== 原有：托管前端目录（保留不变） ==========
app.use(express.static('frontend'));

// 路由挂载（原有代码不变）
const userRoutes = require('./routes/userRoutes');
const routeRoutes = require('./routes/routeRoutes');
const orderRoutes = require('./routes/orderRoutes');
const adminRoutes = require('./routes/adminRoutes');

app.use('/api/users', userRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

app.get('/', (req, res) => {
  res.send('长途汽车订票系统后端服务正常运行（端口：3000）');
});

app.listen(PORT, () => {
  console.log(`后端服务运行在：http://localhost:${PORT}`);
});