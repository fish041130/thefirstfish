const express = require('express');
const router = express.Router();
const routeController = require('../controllers/routeController');

// 查询线路（支持筛选）
router.get('/', routeController.getRoutes);
// 根据ID查询线路
router.get('/:id', routeController.getRouteById);

module.exports = router; // 必须导出router实例