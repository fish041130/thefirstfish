const express = require('express');
const router = express.Router();
// 先确认订单控制器文件存在，且方法已正确导出（如果暂时没实现，先写空函数占位）
const orderController = require('../controllers/orderController');
const auth = require('../middleware/auth'); // 登录验证中间件

// 1. 创建订单（POST请求，需登录）
router.post('/', auth, (req, res) => {
  // 临时占位：先返回成功，后续替换为真实逻辑
  res.json({ orderNo: 'ORD' + Date.now(), message: '订单创建成功' });
});

// 2. 获取我的订单（GET请求，需登录）
router.get('/my', auth, (req, res) => {
  // 临时占位：返回空数组，后续替换为真实逻辑
  res.json([]);
});

// 3. 退票（PUT请求，需登录）
router.put('/:id/refund', auth, (req, res) => {
  res.json({ message: '退票成功' });
});

// 4. 取消订单（PUT请求，需登录）
router.put('/:id/cancel', auth, (req, res) => {
  res.json({ message: '取消订单成功' });
});

module.exports = router;