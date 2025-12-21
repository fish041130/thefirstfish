const express = require('express');
const router = express.Router(); // 必须创建Router实例
const routeController = require('../controllers/routeController');

// 路由映射：路径 + 控制器函数（函数必须是有效异步函数）
router.get('/', routeController.getRoutes);       // 查询线路列表
router.get('/:id', routeController.getRouteById); // 查询单条线路

module.exports = router; // 核心：导出Router实例，不能改！