const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key_123456';

// 登录验证中间件
module.exports = (req, res, next) => {
  try {
    // 从请求头获取Token
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: '未登录，请先登录！' });
    }

    const token = authHeader.split(' ')[1];
    // 验证Token
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // 将用户信息挂载到req.user
    next(); // 放行
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: '登录已过期，请重新登录！' });
    }
    return res.status(401).json({ message: 'Token无效，请重新登录！' });
  }
};