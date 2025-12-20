// routes是路由（接口定义）
const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticate, isAdmin } = require('../middleware/auth');

// 管理员获取所有线路（需要登录+管理员权限）
router.get('/routes', authenticate, isAdmin, adminController.getRoutes);
// 添加线路（需要登录+管理员权限）
router.post('/routes', authenticate, isAdmin, adminController.addRoute);
// 修改线路（需要登录+管理员权限）
router.put('/routes/:id', authenticate, isAdmin, adminController.updateRoute);
// 删除线路（需要登录+管理员权限）
router.delete('/routes/:id', authenticate, isAdmin, adminController.deleteRoute);
// 获取财务统计（需要登录+管理员权限）
router.get('/finance', authenticate, isAdmin, adminController.getFinance);

module.exports = router; // 必须导出router实例