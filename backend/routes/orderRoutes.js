const express = require('express');
const router = express.Router();
const { db } = require('../app'); // 导入数据库连接
const auth = require('../middleware/auth'); // 登录验证中间件

// ========== 修复：优惠计算工具函数（彻底解决天数计算+NaN问题） ==========
const calculateAdvanceDays = (departureTime) => {
  try {
    // 强制转成字符串，避免非字符串输入
    const timeStr = String(departureTime).trim();
    let departDate;

    // 优先尝试直接解析（兼容完整日期时间/纯时间）
    departDate = new Date(timeStr);
    
    // 如果直接解析失败（比如纯时间08:00:00），拼接今日日期再解析
    if (isNaN(departDate.getTime())) {
      const today = new Date().toISOString().split('T')[0]; // 2025-12-21
      departDate = new Date(`${today} ${timeStr}`);
    }

    // 最终兜底：如果日期解析失败，返回0
    if (isNaN(departDate.getTime())) {
      console.warn('发车时间解析失败，时间值：', timeStr);
      return 0;
    }

    const nowDate = new Date();
    const timeDiff = departDate - nowDate;
    const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
    const finalDays = Math.max(days, 0); // 确保返回≥0的数字
    console.log(`发车时间：${timeStr} → 当前时间：${nowDate} → 提前天数：${finalDays}`); // 调试日志
    return finalDays;
  } catch (err) {
    console.error('计算提前天数失败：', err, '发车时间：', departureTime);
    return 0; // 任何异常都返回0
  }
};

const calculateDiscount = async (params) => {
  const { routeId, buyQuantity, advanceDays, isChild, isElderly, departureTime } = params;
  
  let discountRate = 1;
  // 提前3天以上购票9折
  if (advanceDays >= 3) discountRate = 0.9;
  // 儿童/老人8折（优先级更高）
  if (isChild || isElderly) discountRate = 0.8;
  // 周末购票9.5折
  const departDay = new Date(departureTime).getDay(); // 0=周日，6=周六
  if (departDay === 0 || departDay === 6) discountRate = 0.95;
  // 购票2张以上9.8折（取最低折扣）
  if (buyQuantity >= 2) discountRate = Math.min(discountRate, 0.98);
  
  return discountRate;
};
// ========== 工具函数修复结束 ==========

// 1. 创建订单（POST请求，需登录）
router.post('/', auth, async (req, res) => {
  try {
    const { 
      routeId, ticketType, ticketForm, email, phone, ticketPrice,
      buyQuantity = 1, isChild = false, isElderly = false
    } = req.body;
    
    // 参数合法性校验
    if (!routeId || !ticketType || !ticketForm || !ticketPrice) {
      return res.status(400).json({ message: '缺少必填参数（routeId/ticketType/ticketForm/ticketPrice）！' });
    }
    if (!['refundable', 'non_refundable'].includes(ticketType)) {
      return res.status(400).json({ message: '票价类型错误（仅支持refundable/non_refundable）！' });
    }
    if (!['email', 'phone', 'station'].includes(ticketForm)) {
      return res.status(400).json({ message: '取票方式错误（仅支持email/phone/station）！' });
    }
    if (buyQuantity < 1 || buyQuantity > 10) {
      return res.status(400).json({ message: '购票数量需在1-10张之间！' });
    }

    const userId = req.user.id;

    // 校验余票 + 获取发车时间（新增日志，确认数据库返回的发车时间）
    const [route] = await db.query('SELECT remaining_seats, start_time FROM routes WHERE id = ?', [routeId]);
    if (route.length === 0) {
      return res.status(400).json({ message: '该线路不存在！' });
    }
    console.log('数据库返回的发车时间：', route[0].start_time); // 调试日志
    if (route[0].remaining_seats < buyQuantity) {
      return res.status(400).json({ message: `该线路余票不足，剩余${route[0].remaining_seats}座，无法购买${buyQuantity}张！` });
    }

    // 生成订单号
    const orderNo = `ORD${Date.now()}${Math.floor(Math.random() * 900 + 100)}`;

    // 计算提前天数（双重兜底，杜绝NaN）
    const advanceDays = calculateAdvanceDays(route[0].start_time);
    const finalAdvanceDays = Number.isFinite(advanceDays) ? advanceDays : 0;
    console.log('计算出的提前天数：', finalAdvanceDays); // 调试日志

    // 计算折扣和优惠金额
    const discountRate = await calculateDiscount({
      routeId, buyQuantity, advanceDays: finalAdvanceDays, isChild, isElderly,
      departureTime: route[0].start_time
    });
    const originalPrice = Number(ticketPrice) || 0; // 兜底票价为数字
    const discountAmount = Number((originalPrice * buyQuantity * (1 - discountRate)).toFixed(2)); // 保留2位小数
    const finalPrice = Number((originalPrice * buyQuantity * discountRate).toFixed(2));

    // 插入订单（所有值都是数字/字符串，无NaN/null）
    await db.query(`
      INSERT INTO orders (
        order_no, user_id, route_id, ticket_type, ticket_price, 
        ticket_form, email, phone, ticket_status, buy_quantity,
        advance_days, is_child, is_elderly, discount_amount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      orderNo, 
      userId, 
      routeId, 
      ticketType, 
      originalPrice, // 确保是数字
      ticketForm, 
      email || null, 
      phone || null, 
      'paid', 
      buyQuantity,
      finalAdvanceDays, // 兜底后的提前天数（必为数字）
      isChild ? 1 : 0,
      isElderly ? 1 : 0,
      discountAmount // 确保是数字（保留2位小数）
    ]);

    // 扣减余票
    await db.query('UPDATE routes SET remaining_seats = remaining_seats - ? WHERE id = ?', [buyQuantity, routeId]);

    res.json({ 
      orderNo, 
      message: '订单创建成功',
      finalPrice: finalPrice.toFixed(2),
      discountAmount: discountAmount.toFixed(2)
    });
  } catch (error) {
    console.error('创建订单失败：', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
});

// 2. 获取我的订单（GET请求，需登录）
router.get('/my', auth, async (req, res) => {
  try {
    const userId = req.user.id;

    // 查询订单（关联线路表）
    const [orders] = await db.query(`
      SELECT 
        o.order_no, o.ticket_type, o.ticket_price, o.ticket_form, 
        o.ticket_status, o.email, o.phone, r.route_name,
        o.buy_quantity, o.advance_days, o.is_child, o.is_elderly, o.discount_amount
      FROM orders o
      LEFT JOIN routes r ON o.route_id = r.id
      WHERE o.user_id = ?
      ORDER BY o.create_time DESC
    `, [userId]);

    // 格式化订单（终极兜底：确保所有字段都是有效类型）
    const formattedOrders = orders.map(order => {
      // 1. 强制转数字 + 兜底0（核心修复toFixed报错）
      const discount_amount = order.discount_amount === null || order.discount_amount === undefined 
        ? 0 
        : Number(order.discount_amount);
      
      const ticket_price = order.ticket_price === null || order.ticket_price === undefined 
        ? 0 
        : Number(order.ticket_price);
      
      const buy_quantity = order.buy_quantity === null || order.buy_quantity === undefined 
        ? 1 
        : Number(order.buy_quantity);
      
      const advance_days = order.advance_days === null || order.advance_days === undefined 
        ? 0 
        : Number(order.advance_days);

      // 2. 计算最终价格（确保是数字）
      const finalPrice = (ticket_price * buy_quantity - discount_amount).toFixed(2);

      // 修复：取票方式映射（增强兜底，避免未知方式）
      const ticketFormMap = {
        'email': '邮箱接收',
        'phone': '手机接收',
        'station': '车站取票'
      };
      const finalTicketForm = ticketFormMap[order.ticket_form] || order.ticket_form || '未知方式';

      return {
        orderNo: order.order_no || '未知订单号',
        routeName: order.route_name || '未知线路', 
        ticketType: order.ticket_type === 'refundable' ? '可退票' : '不可退票',
        ticketPrice: ticket_price,
        buyQuantity: buy_quantity,
        advanceDays: advance_days,
        crowdType: order.is_child ? '儿童' : (order.is_elderly ? '老人' : '普通'),
        discountAmount: discount_amount.toFixed(2), 
        finalPrice: finalPrice,
        ticketForm: finalTicketForm, // 修复后的取票方式
        status: {
          'pending': '待支付',
          'paid': '已支付',
          'refunded': '已退票',
          'cancelled': '已取消'
        }[order.ticket_status] || '未知状态'
      };
    });
    console.log('后端返回的订单数据：', formattedOrders);
    res.json(formattedOrders);
  } catch (error) {
    console.error('获取订单失败：', error);
    // 调试用：返回具体错误信息（上线后可删除）
    res.status(500).json({ 
      message: '服务器内部错误', 
      error: error.message,
      stack: error.stack // 查看具体哪行出错
    });
  }
});

// 3. 退票（PUT请求，需登录）
router.put('/:id/refund', auth, async (req, res) => {
  try {
    const orderId = req.params.id;
    const userId = req.user.id;

    const [order] = await db.query(`
      SELECT o.route_id, o.ticket_type, o.ticket_status, o.buy_quantity 
      FROM orders o 
      WHERE o.id = ? AND o.user_id = ?
    `, [orderId, userId]);
    
    if (order.length === 0) {
      return res.status(404).json({ message: '订单不存在！' });
    }
    if (order[0].ticket_status !== 'paid') {
      return res.status(400).json({ message: '仅已支付订单可退票！' });
    }
    if (order[0].ticket_type !== 'refundable') {
      return res.status(400).json({ message: '不可退票！' });
    }

    await db.query(`
      UPDATE orders SET ticket_status = 'refunded' WHERE id = ? AND user_id = ?
    `, [orderId, userId]);

    await db.query(`
      UPDATE routes SET remaining_seats = remaining_seats + ? WHERE id = ?
    `, [order[0].buy_quantity, order[0].route_id]);

    res.json({ message: '退票成功，余票已恢复！' });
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

    const [order] = await db.query(`
      SELECT o.route_id, o.ticket_status, o.buy_quantity 
      FROM orders o 
      WHERE o.id = ? AND o.user_id = ?
    `, [orderId, userId]);
    
    if (order.length === 0) {
      return res.status(404).json({ message: '订单不存在！' });
    }
    if (order[0].ticket_status !== 'paid') {
      return res.status(400).json({ message: '仅已支付订单可取消！' });
    }

    await db.query(`
      UPDATE orders SET ticket_status = 'cancelled' WHERE id = ? AND user_id = ?
    `, [orderId, userId]);

    await db.query(`
      UPDATE routes SET remaining_seats = remaining_seats + ? WHERE id = ?
    `, [order[0].buy_quantity, order[0].route_id]);

    res.json({ message: '取消订单成功，余票已恢复！' });
  } catch (error) {
    console.error('取消订单失败：', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
});

// 5. 根据订单号获取订单详情（需登录）
router.get('/orderNo/:orderNo', auth, async (req, res) => {
  try {
    const orderNo = req.params.orderNo;
    const userId = req.user.id;
    const [order] = await db.query(`
      SELECT o.id, o.order_no, o.ticket_type, o.ticket_price, o.ticket_form, 
      o.ticket_status, o.email, o.phone, o.create_time, r.route_name,
      o.buy_quantity, o.advance_days, o.is_child, o.is_elderly, o.discount_amount,
      r.start_time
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