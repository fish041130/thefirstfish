const express = require('express');
const router = express.Router();
const { db } = require('../app'); // 导入数据库连接
// 优先用bcryptjs（兼容性更好，若装了bcrypt可替换为require('bcrypt')）
const bcrypt = require('bcryptjs'); 
const moment = require('moment');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { generateAdminToken, adminAuth } = require('../middleware/adminAuth'); // 导入鉴权中间件

// ====================== 新增：管理员注册接口 ======================
router.post('/register', async (req, res) => {
  try {
    const { username, password, real_name, phone, email } = req.body;
    // 1. 必传参数校验
    if (!username || !password || !real_name || !phone) {
      return res.status(400).json({ 
        code: 400, 
        message: '管理员账号、密码、真实姓名、手机号为必填项' 
      });
    }
    // 2. 检查管理员账号是否已存在
    const [existingAdmin] = await db.query(
      'SELECT id FROM admin WHERE username = ?', 
      [username]
    );
    if (existingAdmin.length > 0) {
      return res.status(400).json({ 
        code: 400, 
        message: '该管理员账号已存在' 
      });
    }
    // 3. 密码加密（和登录逻辑一致）
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    console.log(`管理员${username}注册：密码加密后=${hashedPassword}`); // 新增日志，方便排查
    // 4. 插入admin表（默认启用状态）
    await db.query(`
      INSERT INTO admin (
        username, password, real_name, phone, email, status, create_time
      ) VALUES (?, ?, ?, ?, ?, 1, NOW())
    `, [username, hashedPassword, real_name, phone, email || null]);

    res.json({
      code: 200,
      message: '管理员账号注册成功！'
    });
  } catch (error) {
    console.error('管理员注册接口异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误，注册失败',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// ====================== 1. 管理员登录接口 ======================
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    // 基础参数校验
    if (!username || !password) {
      return res.status(400).json({ 
        code: 400, 
        message: '请输入管理员账号和密码' 
      });
    }

    // 查询管理员（仅启用状态）
    const [admin] = await db.query(
      'SELECT id, password FROM admin WHERE username = ? AND status = 1', 
      [username]
    );
    if (admin.length === 0) {
      return res.status(401).json({ 
        code: 401, 
        message: '管理员账号不存在或已禁用' 
      });
    }
    console.log(`管理员${username}登录：数据库密码=${admin[0].password}，前端传入密码=${password}`); // 新增日志，方便排查

    // 验证密码
    const isPasswordValid = await bcrypt.compare(password, admin[0].password);
    if (!isPasswordValid) {
      console.error(`管理员${username}登录：密码验证失败`); // 新增日志
      return res.status(401).json({ 
        code: 401, 
        message: '密码错误，请重新输入' 
      });
    }

    // 生成管理员Token
    const token = generateAdminToken(admin[0].id);
    res.json({
      code: 200,
      message: '登录成功',
      data: { 
        token, 
        username, 
        adminId: admin[0].id 
      }
    });
  } catch (error) {
    console.error('管理员登录接口异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// ====================== 2. 优惠规则管理 ======================
// 2.1 查询所有优惠规则（支持启用/禁用筛选）
router.get('/discount-rules', adminAuth, async (req, res) => {
  try {
    const { status } = req.query; // 可选参数：status=1 查启用，status=0 查禁用
    let sql = 'SELECT * FROM discount_rules ORDER BY id DESC';
    const params = [];
    
    if (status !== undefined) {
      sql = 'SELECT * FROM discount_rules WHERE status = ? ORDER BY id DESC';
      params.push(status);
    }

    const [rules] = await db.query(sql, params);
    res.json({
      code: 200,
      message: '查询优惠规则成功',
      data: rules
    });
  } catch (error) {
    console.error('查询优惠规则异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// 2.2 新增优惠规则
router.post('/discount-rules', adminAuth, async (req, res) => {
  try {
    const {
      rule_name, season, is_weekend, ticket_type, start_time_range,
      buy_quantity_min, buy_quantity_max, advance_days_min, advance_days_max,
      is_child, is_elderly, discount_rate, status
    } = req.body;

    // 必传参数校验
    if (!rule_name || discount_rate === undefined) {
      return res.status(400).json({ 
        code: 400, 
        message: '规则名称和优惠率为必填项' 
      });
    }
    // 优惠率范围校验
    if (discount_rate < 0 || discount_rate > 1) {
      return res.status(400).json({ 
        code: 400, 
        message: '优惠率需在0-1之间（如0.8代表8折）' 
      });
    }

    // 插入数据库
    const [result] = await db.query(`
      INSERT INTO discount_rules (
        rule_name, season, is_weekend, ticket_type, start_time_range,
        buy_quantity_min, buy_quantity_max, advance_days_min, advance_days_max,
        is_child, is_elderly, discount_rate, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      rule_name, 
      season || null, 
      is_weekend === undefined ? null : is_weekend, 
      ticket_type || null, 
      start_time_range || null,
      buy_quantity_min || 1, 
      buy_quantity_max || 99,
      advance_days_min || 0, 
      advance_days_max || 999,
      is_child === undefined ? null : is_child, 
      is_elderly === undefined ? null : is_elderly, 
      discount_rate, 
      status === undefined ? 1 : status
    ]);

    res.json({
      code: 200,
      message: '新增优惠规则成功',
      data: { ruleId: result.insertId }
    });
  } catch (error) {
    console.error('新增优惠规则异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// 2.3 编辑优惠规则
router.put('/discount-rules/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      rule_name, season, is_weekend, ticket_type, start_time_range,
      buy_quantity_min, buy_quantity_max, advance_days_min, advance_days_max,
      is_child, is_elderly, discount_rate, status
    } = req.body;

    // 必传参数校验
    if (!rule_name || discount_rate === undefined) {
      return res.status(400).json({ 
        code: 400, 
        message: '规则名称和优惠率为必填项' 
      });
    }
    // 优惠率范围校验
    if (discount_rate < 0 || discount_rate > 1) {
      return res.status(400).json({ 
        code: 400, 
        message: '优惠率需在0-1之间（如0.8代表8折）' 
      });
    }

    // 更新数据库
    await db.query(`
      UPDATE discount_rules SET
        rule_name = ?, season = ?, is_weekend = ?, ticket_type = ?, start_time_range = ?,
        buy_quantity_min = ?, buy_quantity_max = ?, advance_days_min = ?, advance_days_max = ?,
        is_child = ?, is_elderly = ?, discount_rate = ?, status = ?, update_time = NOW()
      WHERE id = ?
    `, [
      rule_name, 
      season || null, 
      is_weekend === undefined ? null : is_weekend, 
      ticket_type || null, 
      start_time_range || null,
      buy_quantity_min || 1, 
      buy_quantity_max || 99,
      advance_days_min || 0, 
      advance_days_max || 999,
      is_child === undefined ? null : is_child, 
      is_elderly === undefined ? null : is_elderly, 
      discount_rate, 
      status === undefined ? 1 : status,
      id
    ]);

    res.json({
      code: 200,
      message: '编辑优惠规则成功'
    });
  } catch (error) {
    console.error('编辑优惠规则异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// 2.4 删除优惠规则
router.delete('/discount-rules/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    // 物理删除（也可改为逻辑删除：UPDATE discount_rules SET status=0 WHERE id=?）
    await db.query('DELETE FROM discount_rules WHERE id = ?', [id]);
    
    res.json({
      code: 200,
      message: '删除优惠规则成功'
    });
  } catch (error) {
    console.error('删除优惠规则异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// ====================== 3. 线路管理 ======================
// 3.1 查询所有线路（不变）
router.get('/routes', adminAuth, async (req, res) => {
  try {
    const [routes] = await db.query('SELECT * FROM routes ORDER BY id DESC');
    res.json({
      code: 200,
      message: '查询线路列表成功',
      data: routes
    });
  } catch (error) {
    console.error('查询线路列表异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// 3.2 新增线路（补充price_non_refundable字段）
router.post('/routes', adminAuth, async (req, res) => {
  try {
    // 新增：接收不可退票票价参数
    const { 
      route_name, start_station, end_station, start_time, end_time, ticket_type, 
      price_refundable, price_non_refundable, remaining_seats 
    } = req.body;

    // 新增：校验不可退票票价为必填
    if (!route_name || !start_station || !end_station || !start_time || !price_refundable || !price_non_refundable || !remaining_seats) {
      return res.status(400).json({ 
        code: 400, 
        message: '线路名称、出发站、到达站、发车时间、可退票票价、不可退票票价、余票为必填项' 
      });
    }
    // 新增：校验不可退票票价的数值合法性
    if (isNaN(price_non_refundable) || price_non_refundable <= 0) {
      return res.status(400).json({ 
        code: 400, 
        message: '不可退票票价需为大于0的数字' 
      });
    }
    if (isNaN(price_refundable) || price_refundable <= 0) {
      return res.status(400).json({ 
        code: 400, 
        message: '可退票票价需为大于0的数字' 
      });
    }
    if (isNaN(remaining_seats) || remaining_seats < 0) {
      return res.status(400).json({ 
        code: 400, 
        message: '余票需为大于等于0的数字' 
      });
    }

    // 新增：SQL中加入price_non_refundable字段
    const [result] = await db.query(`
      INSERT INTO routes (
        route_name, start_station, end_station, start_time, end_time, ticket_type, 
        price_refundable, price_non_refundable, remaining_seats
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      route_name, 
      start_station,
      end_station,
      start_time, 
      end_time || null, 
      ticket_type || 'one_way', 
      price_refundable,   // 可退票票价
      price_non_refundable, // 不可退票票价（新增）
      remaining_seats
    ]);

    res.json({
      code: 200,
      message: '新增线路成功',
      data: { routeId: result.insertId }
    });
  } catch (error) {
    console.error('新增线路异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});


// 3.3 编辑线路接口（同步补充price_non_refundable）
router.put('/routes/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      route_name, start_station, end_station, start_time, end_time, ticket_type, 
      price_refundable, price_non_refundable, remaining_seats 
    } = req.body;

    if (!route_name || !start_station || !end_station || !start_time || !price_refundable || !price_non_refundable || !remaining_seats) {
      return res.status(400).json({ 
        code: 400, 
        message: '线路名称、出发站、到达站、发车时间、可退票票价、不可退票票价、余票为必填项' 
      });
    }
    if (isNaN(price_non_refundable) || price_non_refundable <= 0) {
      return res.status(400).json({ 
        code: 400, 
        message: '不可退票票价需为大于0的数字' 
      });
    }
    if (isNaN(price_refundable) || price_refundable <= 0) {
      return res.status(400).json({ 
        code: 400, 
        message: '可退票票价需为大于0的数字' 
      });
    }
    if (isNaN(remaining_seats) || remaining_seats < 0) {
      return res.status(400).json({ 
        code: 400, 
        message: '余票需为大于等于0的数字' 
      });
    }

    await db.query(`
      UPDATE routes SET
        route_name = ?, start_station = ?, end_station = ?, start_time = ?, end_time = ?, ticket_type = ?, 
        price_refundable = ?, price_non_refundable = ?, remaining_seats = ?
      WHERE id = ?
    `, [
      route_name, 
      start_station,
      end_station,
      start_time, 
      end_time || null, 
      ticket_type || 'one_way', 
      price_refundable,
      price_non_refundable, // 新增
      remaining_seats,
      id
    ]);

    res.json({
      code: 200,
      message: '编辑线路成功'
    });
  } catch (error) {
    console.error('编辑线路异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});


// 3.4 删除线路（不变）
router.delete('/routes/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    // 校验线路是否有未完成订单
    const [orders] = await db.query(
      'SELECT id FROM orders WHERE route_id = ? AND ticket_status = "paid"',
      [id]
    );
    if (orders.length > 0) {
      return res.status(400).json({ 
        code: 400, 
        message: '该线路存在已支付订单，禁止删除' 
      });
    }

    // 物理删除线路
    await db.query('DELETE FROM routes WHERE id = ?', [id]);
    
    res.json({
      code: 200,
      message: '删除线路成功'
    });
  } catch (error) {
    console.error('删除线路异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});
// ====================== 4. 车票统计与导出 ======================
// 4.1 按条件统计已售车票
router.post('/tickets/statistics', adminAuth, async (req, res) => {
  try {
    const { start_date, end_date, route_id, ticket_type, ticket_status } = req.body;
    // 构建动态查询条件
    let sql = `
      SELECT 
        o.order_no, 
        DATE_FORMAT(o.create_time, '%Y-%m-%d %H:%i:%s') AS create_time,
        r.route_name,
        -- 修复：取线路表r.ticket_type，而非订单表o.ticket_type，兜底默认单程
        CASE COALESCE(r.ticket_type, 'one_way') WHEN 'one_way' THEN '单程' ELSE '往返' END AS ticket_type_cn,
        o.buy_quantity,
        o.ticket_price,
        o.discount_amount,
        (o.ticket_price * o.buy_quantity - o.discount_amount) AS total_price,
        CASE o.ticket_status 
          WHEN 'paid' THEN '已支付' 
          WHEN 'refunded' THEN '已退票' 
          WHEN 'cancelled' THEN '已取消' 
          ELSE '未知' 
        END AS ticket_status_cn,
        u.username AS user_name
      FROM orders o
      LEFT JOIN routes r ON o.route_id = r.id
      LEFT JOIN users u ON o.user_id = u.id  -- 修复：user → users
      WHERE 1=1
    `;
    const params = [];

    // 时间范围筛选
    if (start_date) {
      sql += ' AND o.create_time >= ?';
      params.push(start_date);
    }
    if (end_date) {
      sql += ' AND o.create_time <= ?';
      params.push(end_date);
    }
    // 线路筛选
    if (route_id) {
      sql += ' AND o.route_id = ?';
      params.push(route_id);
    }
    // 票类型筛选（仍用o.ticket_type，若需匹配线路则改为r.ticket_type）
    if (ticket_type) {
      sql += ' AND r.ticket_type = ?'; // 同步改为线路表的票类型
      params.push(ticket_type);
    }
    // ========== 核心修改：默认只统计“已支付”订单（排除退票/取消） ==========
    // 若前端未传ticket_status，默认用'paid'；若传了则用前端指定的状态
    const targetStatus = ticket_status || 'paid';
    sql += ' AND o.ticket_status = ?';
    params.push(targetStatus);

    // 执行查询
    const [tickets] = await db.query(sql, params);
    // 计算汇总数据（此时仅包含已支付订单，无退票）
    const summary = {
      total_tickets: tickets.reduce((sum, item) => sum + item.buy_quantity, 0),
      total_revenue: tickets.reduce((sum, item) => sum + Number(item.total_price), 0).toFixed(2)
    };

    res.json({
      code: 200,
      message: '统计已售车票成功',
      data: {
        list: tickets,
        summary
      }
    });
  } catch (error) {
    console.error('统计车票异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// 4.2 导出车票统计为Excel（支持打印）
router.post('/tickets/export-excel', adminAuth, async (req, res) => {
  try {
    const { start_date, end_date, route_id, ticket_type, ticket_status } = req.body;
    // 先查询数据（修复：给带括号的别名加反引号）
    let sql = `
      SELECT 
        o.order_no AS \`订单号\`,
        DATE_FORMAT(o.create_time, '%Y-%m-%d %H:%i:%s') AS \`购票时间\`,
        r.route_name AS \`线路名称\`,
        -- 修复：取线路表r.ticket_type，而非订单表o.ticket_type
        CASE COALESCE(r.ticket_type, 'one_way') WHEN 'one_way' THEN '单程' ELSE '往返' END AS \`票类型\`,
        o.buy_quantity AS \`购票数量\`,
        o.ticket_price AS \`单价(元)\`,
        o.discount_amount AS \`优惠金额(元)\`,
        (o.ticket_price * o.buy_quantity - o.discount_amount) AS \`总价(元)\`,
        CASE o.ticket_status 
          WHEN 'paid' THEN '已支付' 
          WHEN 'refunded' THEN '已退票' 
          WHEN 'cancelled' THEN '已取消' 
          ELSE '未知' 
        END AS \`订单状态\`,
        u.username AS \`购票用户\`
      FROM orders o
      LEFT JOIN routes r ON o.route_id = r.id
      LEFT JOIN users u ON o.user_id = u.id  -- 修复：user → users
      WHERE 1=1
    `;
    const params = [];

    if (start_date) sql += ' AND o.create_time >= ?', params.push(start_date);
    if (end_date) sql += ' AND o.create_time <= ?', params.push(end_date);
    if (route_id) sql += ' AND o.route_id = ?', params.push(route_id);
    if (ticket_type) sql += ' AND r.ticket_type = ?', params.push(ticket_type); // 同步改为线路表
    // ========== 核心修改：默认只导出“已支付”订单 ==========
    const targetStatus = ticket_status || 'paid';
    sql += ' AND o.ticket_status = ?';
    params.push(targetStatus);

    const [tickets] = await db.query(sql, params);

    // 创建Excel工作簿（后续逻辑不变）
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(tickets);
    XLSX.utils.book_append_sheet(workbook, worksheet, '车票统计');

    const exportDir = path.join(__dirname, '../public/exports');
    if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir, { recursive: true });
    const fileName = `车票统计_${moment().format('YYYYMMDDHHmmss')}.xlsx`;
    const filePath = path.join(exportDir, fileName);
    XLSX.writeFile(workbook, filePath);

    res.json({
      code: 200,
      message: '导出Excel成功',
      // ========== 仅修改此处：downloadUrl改为后端完整地址 ==========
      data: { downloadUrl: `http://localhost:3000/exports/${fileName}` }
    });
  } catch (error) {
    console.error('导出Excel异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});


// 4.3 导出车票统计为PDF（支持打印）
router.post('/tickets/export-pdf', adminAuth, async (req, res) => {
  try {
    const { start_date, end_date, route_id, ticket_type, ticket_status } = req.body;
    // 查询数据：将所有中文替换为英文（避免乱码）
    let sql = `
      SELECT 
        o.order_no, 
        DATE_FORMAT(o.create_time, '%Y-%m-%d %H:%i:%s') AS create_time,
        r.route_name,
        -- 修复：取线路表r.ticket_type，而非订单表o.ticket_type
        CASE COALESCE(r.ticket_type, 'one_way') WHEN 'one_way' THEN 'One-way' ELSE 'Round-trip' END AS ticket_type_en,
        o.buy_quantity,
        o.ticket_price,
        o.discount_amount,
        (o.ticket_price * o.buy_quantity - o.discount_amount) AS total_price,
        -- 订单状态：替换为英文
        CASE o.ticket_status 
          WHEN 'paid' THEN 'Paid' 
          WHEN 'refunded' THEN 'Refunded' 
          WHEN 'cancelled' THEN 'Cancelled' 
          ELSE 'Unknown' 
        END AS ticket_status_en,
        u.username AS user_name
      FROM orders o
      LEFT JOIN routes r ON o.route_id = r.id
      LEFT JOIN users u ON o.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (start_date) sql += ' AND o.create_time >= ?', params.push(start_date);
    if (end_date) sql += ' AND o.create_time <= ?', params.push(end_date);
    if (route_id) sql += ' AND o.route_id = ?', params.push(route_id);
    if (ticket_type) sql += ' AND r.ticket_type = ?', params.push(ticket_type); // 同步改为线路表
    const targetStatus = ticket_status || 'paid';
    sql += ' AND o.ticket_status = ?';
    params.push(targetStatus);

    const [tickets] = await db.query(sql, params);
    const summary = {
      total_tickets: tickets.reduce((sum, item) => sum + item.buy_quantity, 0),
      total_revenue: tickets.reduce((sum, item) => sum + Number(item.total_price), 0).toFixed(2)
    };

    // 导出目录处理
    const exportDir = path.resolve(__dirname, '../public/exports');
    if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir, { recursive: true });
    const fileName = `ticket_statistics_${moment().format('YYYYMMDDHHmmss')}.pdf`;
    const filePath = path.join(exportDir, fileName);

    // PDF配置（默认字体支持英文）
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 15, right: 15, bottom: 15, left: 15 },
      bufferPages: true,
      autoFirstPage: false
    });
    const writeStream = fs.createWriteStream(filePath);
    doc.pipe(writeStream);

    // 新增页面（默认字体）
    doc.addPage();


    // ========== 全英文渲染内容 ==========
    // 标题
    doc.fontSize(16).text('Bus Ticket Sales Statistics', { align: 'center' });
    doc.moveDown(0.5);

    // 统计条件（英文标签）
    doc.fontSize(9).text(
      `Time Range: ${start_date || 'Unlimited'} to ${end_date || 'Unlimited'} | Route: ${route_id ? 'Specified' : 'All'} | Ticket Type: ${ticket_type ? (ticket_type === 'one_way' ? 'One-way' : 'Round-trip') : 'All'}`,
      { align: 'left' }
    );
    doc.moveDown(0.5);

    // 汇总信息（英文）
    doc.fontSize(10).text(`Total Tickets: ${summary.total_tickets} | Total Revenue: ¥ ${summary.total_revenue}`, { align: 'left' });
    doc.moveDown(1);

    // 表头（英文）
    doc.fontSize(8).text('Order No | Create Time | Route | Type | Qty | Price | Discount | Total | Status | User', { align: 'left' });
    doc.lineWidth(0.3).moveTo(doc.x, doc.y).lineTo(doc.page.width - 30, doc.y).stroke();
    doc.moveDown(0.3);

    // 数据行（已无中文）
    doc.fontSize(7);
    tickets.forEach((ticket, index) => {
      if (index > 0 && index % 20 === 0) {
        doc.addPage().fontSize(7); // 分页后重置字体
      }
      doc.text(
        `${ticket.order_no} | ${ticket.create_time} | ${ticket.route_name} | ${ticket.ticket_type_en} | ${ticket.buy_quantity} | ¥${ticket.ticket_price} | ¥${ticket.discount_amount} | ¥${ticket.total_price} | ${ticket.ticket_status_en} | ${ticket.user_name || 'Unknown'}`,
        { align: 'left' }
      );
      doc.moveDown(0.2);
    });


    // 流处理
    writeStream.on('finish', () => {
      res.json({
        code: 200,
        message: '导出PDF成功',
        data: { downloadUrl: `http://localhost:3000/exports/${fileName}` }
      });
    });
    writeStream.on('error', (err) => {
      console.error('PDF Write Stream Error:', err);
      res.status(500).json({ code: 500, message: 'Failed to write PDF file' });
    });
    doc.end();
  } catch (error) {
    console.error('Export PDF Error:', error);
    res.status(500).json({ 
      code: 500, 
      message: 'Server Internal Error',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Unknown Error'
    });
  }
});

// ====================== 5. 财务结算管理 ======================
// 5.1 生成财务结算单（月度/季度/年度）
router.post('/financial/settlement', adminAuth, async (req, res) => {
  try {
    const { settlement_type, settlement_period } = req.body;
    const adminId = req.adminId;

    // 必传参数校验
    if (!settlement_type || !settlement_period) {
      return res.status(400).json({ 
        code: 400, 
        message: '结算类型和结算周期为必填项' 
      });
    }
    // 校验结算类型
    if (!['month', 'quarter', 'year'].includes(settlement_type)) {
      return res.status(400).json({ 
        code: 400, 
        message: '结算类型仅支持：month（月度）、quarter（季度）、year（年度）' 
      });
    }

    // 计算结算时间范围
    let start_date, end_date;
    if (settlement_type === 'month') {
      // 月度：2025-12 → 2025-12-01 至 2025-12-31
      start_date = moment(`${settlement_period}-01`).format('YYYY-MM-DD 00:00:00');
      end_date = moment(`${settlement_period}-01`).endOf('month').format('YYYY-MM-DD 23:59:59');
    } else if (settlement_type === 'quarter') {
      // 季度：2025-Q4 → 2025-10-01 至 2025-12-31
      const [year, quarter] = settlement_period.split('-Q');
      const startMonth = (quarter - 1) * 3 + 1;
      start_date = moment(`${year}-${startMonth}-01`).format('YYYY-MM-DD 00:00:00');
      end_date = moment(`${year}-${quarter * 3}-01`).endOf('month').format('YYYY-MM-DD 23:59:59');
    } else if (settlement_type === 'year') {
      // 年度：2025 → 2025-01-01 至 2025-12-31
      start_date = moment(`${settlement_period}-01-01`).format('YYYY-MM-DD 00:00:00');
      end_date = moment(`${settlement_period}-12-31`).format('YYYY-MM-DD 23:59:59');
    }

    // 统计该周期的已支付订单数据
    const [stats] = await db.query(`
      SELECT 
        SUM(buy_quantity) AS total_tickets_sold,
        SUM(ticket_price * buy_quantity - discount_amount) AS total_revenue
      FROM orders
      WHERE create_time BETWEEN ? AND ? AND ticket_status = 'paid'
    `, [start_date, end_date]);

    // ========== 核心修复：类型转换+兜底 ==========
    const total_tickets_sold = Number(stats[0].total_tickets_sold) || 0;
    const total_revenue = Number(stats[0].total_revenue) || 0;

    // 插入结算单
    const [result] = await db.query(`
      INSERT INTO financial_settlement (
        settlement_type, settlement_period, total_tickets_sold, total_revenue, admin_id
      ) VALUES (?, ?, ?, ?, ?)
    `, [
      settlement_type,
      settlement_period,
      total_tickets_sold,
      total_revenue.toFixed(2), // 现在可安全调用toFixed
      adminId
    ]);

    // 可选：关联订单到结算单
    const settlementId = result.insertId;
    await db.query(`
      UPDATE orders SET settlement_id = ? 
      WHERE create_time BETWEEN ? AND ? AND ticket_status = 'paid' AND settlement_id IS NULL
    `, [settlementId, start_date, end_date]);

    res.json({
      code: 200,
      message: '生成财务结算单成功',
      data: {
        settlement_id: settlementId,
        settlement_type,
        settlement_period,
        total_tickets_sold,
        total_revenue: total_revenue.toFixed(2),
        start_date,
        end_date
      }
    });
  } catch (error) {
    console.error('生成财务结算单异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// 5.2 查询财务结算单列表
router.get('/financial/settlement', adminAuth, async (req, res) => {
  try {
    const [settlements] = await db.query(`
      SELECT 
        fs.*,
        a.username AS admin_name,
        DATE_FORMAT(fs.create_time, '%Y-%m-%d %H:%i:%s') AS create_time_cn
      FROM financial_settlement fs
      LEFT JOIN admin a ON fs.admin_id = a.id
      ORDER BY fs.id DESC
    `);

    res.json({
      code: 200,
      message: '查询财务结算单成功',
      data: settlements
    });
  } catch (error) {
    console.error('查询财务结算单异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

// 5.3 查询单条结算单详情
router.get('/financial/settlement/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    // 查询结算单基本信息
    const [settlement] = await db.query(`
      SELECT 
        fs.*,
        a.username AS admin_name,
        DATE_FORMAT(fs.create_time, '%Y-%m-%d %H:%i:%s') AS create_time_cn
      FROM financial_settlement fs
      LEFT JOIN admin a ON fs.admin_id = a.id
      WHERE fs.id = ?
    `, [id]);

    if (settlement.length === 0) {
      return res.status(404).json({ 
        code: 404, 
        message: '结算单不存在' 
      });
    }

    // 查询该结算单关联的订单
    const [orders] = await db.query(`
      SELECT 
        o.order_no,
        DATE_FORMAT(o.create_time, '%Y-%m-%d %H:%i:%s') AS create_time,
        r.route_name,
        o.buy_quantity,
        o.ticket_price,
        o.discount_amount,
        (o.ticket_price * o.buy_quantity - o.discount_amount) AS total_price
      FROM orders o
      LEFT JOIN routes r ON o.route_id = r.id
      WHERE o.settlement_id = ?
    `, [id]);

    res.json({
      code: 200,
      message: '查询结算单详情成功',
      data: {
        settlement: settlement[0],
        orders
      }
    });
  } catch (error) {
    console.error('查询结算单详情异常：', error);
    res.status(500).json({ 
      code: 500, 
      message: '服务器内部错误',
      error: process.env.NODE_ENV === 'development' ? error.message : '未知错误'
    });
  }
});

module.exports = router;