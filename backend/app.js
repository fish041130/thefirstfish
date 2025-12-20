//入口文件
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise'); // 支持async/await的mysql2
require('dotenv').config();

// 1. 创建数据库连接池（核心：密码改为871125）
const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: '871125', // 你的MySQL密码
  database: process.env.DB_NAME || 'bus_ticket_db', // 确保数据库名正确
  port: 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// 测试数据库连接
db.getConnection()
  .then(conn => {
    console.log('数据库连接成功！');
    conn.release(); // 释放连接
  })
  .catch(err => {
    console.error('数据库连接失败：', err);
    process.exit(1); // 连接失败则退出服务
  });

// 2. 导出db供控制器使用（关键：解决db undefined问题）
module.exports = { db };

// 3. 初始化Express应用
const app = express();
const PORT = process.env.PORT || 3000;

// 跨域配置（允许所有前端端口访问）
app.use(cors({
  origin: '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// 解析JSON请求体（必须有，否则收不到前端参数）
app.use(express.json());

// 4. 导入并挂载路由（需在db导出后）
const userRoutes = require('./routes/userRoutes');
const routeRoutes = require('./routes/routeRoutes');
const orderRoutes = require('./routes/orderRoutes');

app.use('/api/users', userRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/orders', orderRoutes);

// 测试接口
app.get('/', (req, res) => {
  res.send('长途汽车订票系统后端服务正常运行（端口：3000）');
});

// 启动服务
app.listen(PORT, () => {
  console.log(`后端服务运行在：http://localhost:${PORT}`);
});