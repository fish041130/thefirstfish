//中间件的登陆验证
const jwt = require('jsonwebtoken');

// Token验证中间件（密钥必须和生成Token时一致）
module.exports = (req, res, next) => {
  try {
    // 1. 获取请求头中的Token
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: '未登录，请先登录！' });
    }

    // 2. 提取Token（格式：Bearer xxx → 取xxx）
    const token = authHeader.split(' ')[1];
    
    // 3. 验证Token（密钥必须和登录接口一致）
    const decoded = jwt.verify(token, 'bus-ticket-secret-2025');
    
    // 4. 将用户信息挂载到req，供后续接口使用
    req.user = decoded;
    next(); // 放行到下一个中间件/接口
  } catch (error) {
    // Token过期/无效 → 返回401
    return res.status(401).json({ message: '登录状态失效，请重新登录！' });
  }
};