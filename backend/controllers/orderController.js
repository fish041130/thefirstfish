// 订单控制器（最简占位版）
exports.createOrder = async (req, res) => {
  try {
    // 后续补充真实的创建订单逻辑
    res.json({ orderNo: 'ORD' + Date.now(), message: '订单创建成功' });
  } catch (error) {
    res.status(500).json({ message: '创建订单失败' });
  }
};

exports.getMyOrders = async (req, res) => {
  try {
    // 后续补充真实的查询订单逻辑
    res.json([]);
  } catch (error) {
    res.status(500).json({ message: '获取订单失败' });
  }
};

exports.refundOrder = async (req, res) => {
  try {
    res.json({ message: '退票成功' });
  } catch (error) {
    res.status(500).json({ message: '退票失败' });
  }
};

exports.cancelOrder = async (req, res) => {
  try {
    res.json({ message: '取消订单成功' });
  } catch (error) {
    res.status(500).json({ message: '取消订单失败' });
  }
};