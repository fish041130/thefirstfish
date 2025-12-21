const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../app');
const auth = require('../middleware/auth');

// 密钥（建议放.env文件，这里临时写）
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key_123456';

// 1. 用户登录
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: '用户名/密码不能为空！' });
    }

    // 查询用户
    const [users] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
    if (users.length === 0) {
      return res.status(400).json({ message: '用户名或密码错误！' });
    }
    const user = users[0];

    // 验证密码
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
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

// 2. 获取当前用户信息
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