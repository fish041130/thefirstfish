const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../app');
const auth = require('../middleware/auth');

// 密钥（建议放.env文件，这里临时写）
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key_123456';

// ========== 新增：用户注册接口 ==========
router.post('/register', async (req, res) => {
  try {
    const { username, password, real_name, phone, email } = req.body;
    // 1. 必传参数校验
    if (!username || !password || !real_name || !phone) {
      return res.status(400).json({ message: '用户名、密码、真实姓名、手机号不能为空！' });
    }
    // 2. 检查用户名是否已存在（表名是 users，和你现有代码一致）
    const [existingUsers] = await db.query('SELECT id FROM users WHERE username = ?', [username]);
    if (existingUsers.length > 0) {
      return res.status(400).json({ message: '用户名已存在！' });
    }
    // 3. 密码加密（和登录逻辑一致）
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    console.log(`普通用户${username}注册：密码加密后=${hashedPassword}`); // 新增日志，方便排查
    // 4. 插入 users 表（role 默认给 user，管理员后续单独处理）
    await db.query(
      'INSERT INTO users (username, password, real_name, phone, email, role, status) VALUES (?, ?, ?, ?, ?, "user", 1)',
      [username, hashedPassword, real_name, phone, email || null]
    );
    // 5. 返回成功
    res.status(201).json({ message: '注册成功！请登录' });
  } catch (error) {
    console.error('用户注册失败：', error);
    res.status(500).json({ message: '服务器内部错误，注册失败' });
  }
});

// 1. 用户登录（原有代码，不动）
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: '用户名/密码不能为空！' });
    }

    // 查询用户（表名 users，不动）
    const [users] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
    if (users.length === 0) {
      return res.status(400).json({ message: '用户名或密码错误！' });
    }
    const user = users[0];
    console.log(`普通用户${username}登录：数据库密码=${user.password}，前端传入密码=${password}`); // 新增日志，方便排查

    // 验证密码
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      console.error(`普通用户${username}登录：密码验证失败`); // 新增日志
      return res.status(400).json({ message: '用户名或密码错误！' });
    }

    // 生成Token
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // 返回用户信息（不含密码）
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        real_name: user.real_name,
        role: user.role
      }
    });
  } catch (error) {
    console.error('登录失败：', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
});

// 2. 获取当前用户信息（原有代码，不动）
router.get('/info', auth, async (req, res) => {
  try {
    const [users] = await db.query('SELECT id, username, real_name, role FROM users WHERE id = ?', [req.user.id]);
    if (users.length === 0) {
      return res.status(404).json({ message: '用户不存在！' });
    }
    res.json({ user: users[0] });
  } catch (error) {
    console.error('获取用户信息失败：', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
});

module.exports = router; // 核心：导出Router实例