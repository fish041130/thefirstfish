const express = require('express');
const router = express.Router();
const { db } = require('../app'); // 引入数据库连接
const auth = require('../middleware/auth'); // 登录验证中间件

// 1. 创建订单（POST请求，需登录）
router.post('/', auth, async (req, res) => {
  try {
    const { routeId, ticketType, ticketForm, email, phone, ticketPrice } = req.body;
    
    // 补充：参数合法性校验（防止传空/传错值）
    if (!routeId || !ticketType || !ticketForm || !ticketPrice) {
      return res.status(400).json({ message: '缺少必填参数（routeId/ticketType/ticketForm/ticketPrice）！' });
    }
    if (!['refundable', 'non_refundable'].includes(ticketType)) {
      return res.status(400).json({ message: '票价类型错误（仅支持refundable/non_refundable）！' });
    }
    if (!['email', 'phone', 'station'].includes(ticketForm)) {
      return res.status(400).json({ message: '取票方式错误（仅支持email/phone/station）！' });
    }

    const userId = req.user.id; // 从auth中间件获取当前登录用户ID

    // 补充：校验余票是否充足
    const [route] = await db.query('SELECT remaining_seats FROM routes WHERE id = ?', [routeId]);
    if (route.length === 0) {
      return res.status(400).json({ message: '该线路不存在！' });
    }
    if (route[0].remaining_seats <= 0) {
      return res.status(400).json({ message: '该线路余票不足，无法订票！' });
    }

    // 生成唯一订单号
    const orderNo = `ORD${Date.now()}${Math.floor(Math.random() * 900 + 100)}`;

    // 插入订单（匹配你的orders表结构）
    await db.query(`
      INSERT INTO orders (
        order_no, user_id, route_id, ticket_type, ticket_price, 
        ticket_form, email, phone, ticket_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      orderNo, 
      userId, 
      routeId, 
      ticketType, // 原样存入，无篡改
      ticketPrice, 
      ticketForm, 
      email || null, 
      phone || null, 
      'paid' // 订单状态默认设为已支付（匹配你的ENUM值）
    ]);

    // 补充：扣减该线路的余票
    await db.query('UPDATE routes SET remaining_seats = remaining_seats - 1 WHERE id = ?', [routeId]);

    res.json({ orderNo, message: '订单创建成功' });
  } catch (error) {
    console.error('创建订单失败：', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
});

// 2. 获取我的订单（GET请求，需登录 → 接口路径是 /api/orders/my）
router.get('/my', auth, async (req, res) => {
  try {
    const userId = req.user.id; // 当前登录用户ID

    // 查询当前用户的所有订单（关联线路表获取线路名称）
    const [orders] = await db.query(`
      SELECT 
        o.order_no, o.ticket_type, o.ticket_price, o.ticket_form, 
        o.ticket_status, o.email, o.phone, r.route_name
      FROM orders o
      LEFT JOIN routes r ON o.route_id = r.id
      WHERE o.user_id = ?
      ORDER BY o.create_time DESC
    `, [userId]);

    // 格式化订单数据（匹配前端显示需求）
    const formattedOrders = orders.map(order => ({
      orderNo: order.order_no,
      routeName: order.route_name || '未知线路',
      ticketType: order.ticket_type === 'refundable' ? '可退票' : '不可退票', // 逻辑正确
      ticketPrice: order.ticket_price,
      ticketForm: {
        'email': '邮箱接收',
        'phone': '手机接收',
        'station': '车站取票'
      }[order.ticket_form] || '未知方式',
      status: {
        'pending': '待支付',
        'paid': '已支付',
        'refunded': '已退票',
        'cancelled': '已取消'
      }[order.ticket_status] || '未知状态'
    }));

    res.json(formattedOrders);
  } catch (error) {
    console.error('获取订单失败：', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
});

// 3. 退票（PUT请求，需登录）
router.put('/:id/refund', auth, async (req, res) => {
  try {
    const orderId = req.params.id;
    const userId = req.user.id;

    // 补充：校验订单是否存在且属于当前用户
    const [order] = await db.query('SELECT route_id FROM orders WHERE id = ? AND user_id = ?', [orderId, userId]);
    if (order.length === 0) {
      return res.status(400).json({ message: '该订单不存在或不属于你！' });
    }

    // 仅允许修改自己的订单状态为已退票
    await db.query(`
      UPDATE orders 
      SET ticket_status = 'refunded' 
      WHERE id = ? AND user_id = ?
    `, [orderId, userId]);

    // 补充：退票后恢复余票
    await db.query('UPDATE routes SET remaining_seats = remaining_seats + 1 WHERE id = ?', [order[0].route_id]);

    res.json({ message: '退票成功' });
  } catch (error) {
    console.error('退票失败：', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
});

// 4. 取消订单（PUT请求，需登录）
router.put('/:id/cancel', auth, async (req, res) => {
  try {
    const orderId = req.params.id;
    const userId = req.user.id;

    // 补充：校验订单是否存在且属于当前用户
    const [order] = await db.query('SELECT route_id FROM orders WHERE id = ? AND user_id = ?', [orderId, userId]);
    if (order.length === 0) {
      return res.status(400).json({ message: '该订单不存在或不属于你！' });
    }

    // 仅允许修改自己的订单状态为已取消
    await db.query(`
      UPDATE orders 
      SET ticket_status = 'cancelled' 
      WHERE id = ? AND user_id = ?
    `, [orderId, userId]);

    // 补充：取消订单后恢复余票
    await db.query('UPDATE routes SET remaining_seats = remaining_seats + 1 WHERE id = ?', [order[0].route_id]);

    res.json({ message: '取消订单成功' });
  } catch (error) {
    console.error('取消订单失败：', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
});


// 新增：根据订单号获取订单详情（需登录）
router.get('/orderNo/:orderNo', auth, async (req, res) => {
  try {
    const orderNo = req.params.orderNo;
    const userId = req.user.id; // 仅允许查询当前用户的订单
    const [order] = await db.query(`
      SELECT o.id, o.order_no, o.ticket_type, o.ticket_price, o.ticket_form, o.ticket_status, o.email, o.phone, o.create_time, r.route_name
      FROM orders o
      LEFT JOIN routes r ON o.route_id = r.id
      WHERE o.order_no = ? AND o.user_id = ?
    `, [orderNo, userId]);

    if (order.length === 0) {
      return res.status(404).json({ message: '该订单不存在或不属于你！' });
    }
    res.json(order[0]);
  } catch (error) {
    console.error('获取订单详情失败：', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
});



module.exports = router;