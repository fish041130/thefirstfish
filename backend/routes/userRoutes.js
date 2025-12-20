const express = require('express');
const router = express.Router();
// 确认控制器文件路径正确，且方法已导出
const userController = require('../controllers/userController');
// 确认中间件文件路径正确，且导出的是函数
const auth = require('../middleware/auth');

// 注册（POST请求，处理函数是userController.register）
router.post('/register', userController.register);
// 登录（POST请求，处理函数是userController.login）
router.post('/login', userController.login);
// 获取用户信息（GET请求，先过auth中间件，再过userController.getUserInfo）
router.get('/info', auth, userController.getUserInfo);

// 必须导出router
module.exports = router;