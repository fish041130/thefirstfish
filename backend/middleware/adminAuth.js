const jwt = require('jsonwebtoken'); // 需安装：npm i jsonwebtoken

// 管理员Token密钥（与普通用户区分）
const ADMIN_SECRET = 'admin_secret_123456';

// 管理员登录生成Token
const generateAdminToken = (adminId) => {
  return jwt.sign({ adminId }, ADMIN_SECRET, { expiresIn: '8h' });
};

// 管理员接口鉴权中间件
const adminAuth = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ message: '管理员未登录，请先登录' });
    }
    // 验证Token
    const decoded = jwt.verify(token, ADMIN_SECRET);
    req.adminId = decoded.adminId; // 挂载管理员ID到请求对象
    next();
  } catch (error) {
    return res.status(403).json({ message: '管理员Token无效/过期，请重新登录' });
  }
};

module.exports = { generateAdminToken, adminAuth };