//Vue入口
// 引入Vue（前端启动后会加载node_modules里的Vue）
import { createApp } from '../node_modules/vue/dist/vue.esm-browser.js';
import api from './api.js';

// 创建Vue实例
const app = createApp({});

// 全局挂载接口对象（所有页面可通过$api调用）
app.config.globalProperties.$api = api;

// 全局工具函数：判断是否登录（原有逻辑，完全保留）
app.config.globalProperties.$isLogin = () => {
  return localStorage.getItem('token') !== null;
};

// 全局工具函数：跳转到登录页（原有逻辑，完全保留）
app.config.globalProperties.$goLogin = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/pages/login.html';
};

// ========== 新增：角色区分的工具函数（仅添加，不改动原有） ==========
// 全局工具函数：判断是否为用户登录
app.config.globalProperties.$isUserLogin = () => {
  return localStorage.getItem('role') === 'user' && localStorage.getItem('userToken') !== null;
};

// 全局工具函数：判断是否为管理员登录
app.config.globalProperties.$isAdminLogin = () => {
  return localStorage.getItem('role') === 'admin' && localStorage.getItem('adminToken') !== null;
};

// 全局工具函数：管理员退出并跳转到登录页
app.config.globalProperties.$goAdminLogin = () => {
  localStorage.removeItem('adminToken');
  localStorage.removeItem('role');
  window.location.href = '/pages/login.html';
};

// 全局工具函数：用户退出并跳转到登录页（增强版，兼容原有）
app.config.globalProperties.$goUserLogin = () => {
  localStorage.removeItem('userToken');
  localStorage.removeItem('role');
  window.location.href = '/pages/login.html';
};

// 全局工具函数：跳转到管理员首页
app.config.globalProperties.$goAdminHome = () => {
  window.location.href = '/pages/admin/index.html';
};

// 全局工具函数：跳转到用户首页
app.config.globalProperties.$goUserHome = () => {
  window.location.href = '/pages/user/index.html';
};

// 导出Vue实例（供其他页面使用）
export default app;