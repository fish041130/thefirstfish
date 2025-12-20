//用户相关
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
// 关键：正确引入app.js导出的数据库连接
const { db } = require('../app'); 

// 1. 注册接口（支持密码加密）
exports.register = async (req, res) => {
  try {
    const { username, password, real_name, phone, email } = req.body;

    // 校验必填参数
    if (!username || !password || !real_name || !phone) {
      return res.status(400).json({ message: '用户名/密码/真实姓名/手机号不能为空！' });
    }

    // 检查用户名是否已存在
    const [existingUsers] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
    if (existingUsers.length > 0) {
      return res.status(400).json({ message: '用户名已存在！' });
    }

    // 密码加密（避免明文存储）
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 插入用户到数据库
    await db.query(
      'INSERT INTO users (username, password, real_name, phone, email) VALUES (?, ?, ?, ?, ?)',
      [username, hashedPassword, real_name, phone, email || '']
    );

    res.status(201).json({ message: '注册成功！请登录' });
  } catch (error) {
    console.error('注册接口错误：', error);
    res.status(500).json({ message: '服务器内部错误！' });
  }
};

// 2. 登录接口（修复db undefined + 兼容加密/明文密码）
exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    // 校验参数
    if (!username || !password) {
      return res.status(400).json({ message: '用户名和密码不能为空！' });
    }

    // 查询用户（db已正常引入，不再undefined）
    const [users] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
    if (users.length === 0) {
      return res.status(401).json({ message: '用户名不存在！' });
    }
    const user = users[0];

    // 兼容两种密码验证（先试加密，失败则试明文，方便测试）
    let passwordValid = false;
    try {
      passwordValid = await bcrypt.compare(password, user.password);
    } catch (e) {
      // 加密验证失败，尝试明文对比（仅测试用，上线后删除）
      passwordValid = (user.password === password);
    }
    if (!passwordValid) {
      return res.status(401).json({ message: '密码错误！' });
    }

    // 生成Token（密钥统一）
    const token = jwt.sign(
      { id: user.id, username: user.username },
      'bus-ticket-secret-2025',
      { expiresIn: '2h' }
    );

    // 返回Token+用户信息（前端能正常保存）
    res.status(200).json({
      token: token,
      user: {
        id: user.id,
        username: user.username,
        real_name: user.real_name,
        phone: user.phone,
        email: user.email
      },
      message: '登录成功！'
    });
  } catch (error) {
    console.error('登录接口错误：', error);
    res.status(500).json({ message: '服务器内部错误！' });
  }
};

// 3. 获取用户信息接口（验证Token有效性）
exports.getUserInfo = async (req, res) => {
  try {
    // 从Token中获取用户ID（auth中间件已验证Token）
    const userId = req.user.id;
    const [users] = await db.query(
      'SELECT id, username, real_name, phone, email FROM users WHERE id = ?',
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ message: '用户不存在！' });
    }

    res.status(200).json({ user: users[0] });
  } catch (error) {
    console.error('获取用户信息错误：', error);
    res.status(500).json({ message: '服务器内部错误！' });
  }
};