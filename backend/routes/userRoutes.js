const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../app');
const auth = require('../middleware/auth');

// 密钥（建议放.env文件，这里临时写）
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key_123456';

// ========== 新增：用户端获取单条线路详情接口 ==========
router.get('/routes/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    // 查询线路表，返回前端需要的所有字段（含ticket_type）
    const [routes] = await db.query(`
      SELECT 
        id, route_name, start_station, end_station, 
        start_time, end_time, remaining_seats, 
        price_refundable, price_non_refundable, ticket_type 
      FROM routes WHERE id = ?
    `, [id]);

    if (routes.length === 0) {
      return res.status(404).json({ message: '线路不存在！' });
    }

    res.json(routes[0]); // 返回完整线路信息（含ticket_type）
  } catch (error) {
    console.error('用户端获取线路详情失败：', error);
    res.status(500).json({ message: '服务器内部错误，无法获取线路信息' });
  }
});

// ========== 原有代码开始（完全不变） ==========
// 新增：用户注册接口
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

// ========== 新增：优惠规则匹配接口（用户端调用） ==========
// 接口说明：根据用户购票条件，匹配后台启用的最优优惠规则
router.get('/discount-rules/match', async (req, res) => {
  try {
    // 接收用户端传递的购票条件（前端传啥查啥，兼容非必传）
    const {
      season,        // 季节：春季/夏季/秋季/冬季/不限
      is_weekend,    // 是否周末：1=是/0=否/不限
      ticket_type,   // 票类型：one_way/round_trip/不限
      buy_quantity,  // 购票数量
      advance_days,  // 提前购票天数
      is_child,      // 是否儿童：1=是/0=否/不限
      is_elderly,    // 是否老人：1=是/0=否/不限
      is_student     // 扩展：是否学生（可选，根据你的规则表字段加）
    } = req.query;

    // 构建查询条件（仅匹配「启用状态」的规则）
    let sql = `SELECT * FROM discount_rules WHERE status = 1 `;
    const params = [];

    // 1. 季节匹配（支持「不限」/null）
    if (season && season !== '不限') {
      sql += ' AND (season = ? OR season = "不限" OR season IS NULL)';
      params.push(season);
    }

    // 2. 是否周末匹配（支持「不限」/null）
    if (is_weekend !== undefined && is_weekend !== '不限') {
      sql += ' AND (is_weekend = ? OR is_weekend = "不限" OR is_weekend IS NULL)';
      params.push(is_weekend);
    }

    // 3. 票类型匹配（支持「不限」/null）
    if (ticket_type && ticket_type !== '不限') {
      sql += ' AND (ticket_type = ? OR ticket_type = "不限" OR ticket_type IS NULL)';
      params.push(ticket_type);
    }

    // 4. 购票数量匹配（需在规则的数量区间内）
    if (buy_quantity) {
      sql += ' AND buy_quantity_min <= ? AND buy_quantity_max >= ?';
      params.push(buy_quantity, buy_quantity);
    }

    // 5. 提前购票天数匹配（需在规则的天数区间内）
    if (advance_days) {
      sql += ' AND advance_days_min <= ? AND advance_days_max >= ?';
      params.push(advance_days, advance_days);
    }

    // 6. 是否儿童匹配（支持「不限」/null）
    if (is_child !== undefined && is_child !== '不限') {
      sql += ' AND (is_child = ? OR is_child = "不限" OR is_child IS NULL)';
      params.push(is_child);
    }

    // 7. 是否老人匹配（支持「不限」/null）
    if (is_elderly !== undefined && is_elderly !== '不限') {
      sql += ' AND (is_elderly = ? OR is_elderly = "不限" OR is_elderly IS NULL)';
      params.push(is_elderly);
    }

    // 8. 扩展：是否学生匹配（如果规则表有该字段则启用）
    if (is_student !== undefined && is_student !== '不限') {
      sql += ' AND (is_student = ? OR is_student = "不限" OR is_student IS NULL)';
      params.push(is_student);
    }

    // 核心：按优惠率从高到低排序，取最优规则（折扣率越小优惠越大，比如0.7>0.8）
    sql += ' ORDER BY discount_rate ASC LIMIT 1';

    // 执行查询
    const [matchRules] = await db.query(sql, params);
    const matchRule = matchRules.length > 0 ? matchRules[0] : null;

    // 返回结果（无匹配规则则返回null，前端处理为无优惠）
    res.json({
      code: 200,
      message: '匹配优惠规则成功',
      data: matchRule
    });
  } catch (error) {
    console.error('匹配优惠规则异常：', error);
    res.status(500).json({
      code: 500,
      message: '服务器内部错误，无法匹配优惠规则'
    });
  }
});

module.exports = router;