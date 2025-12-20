//Vue入口
// 引入Vue（前端启动后会加载node_modules里的Vue）
import { createApp } from '../node_modules/vue/dist/vue.esm-browser.js';
import api from './api.js';

// 创建Vue实例
const app = createApp({});

// 全局挂载接口对象（所有页面可通过$api调用）
app.config.globalProperties.$api = api;

// 全局工具函数：判断是否登录
app.config.globalProperties.$isLogin = () => {
  return localStorage.getItem('token') !== null;
};

// 全局工具函数：跳转到登录页
app.config.globalProperties.$goLogin = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/pages/login.html';
};

// 导出Vue实例（供其他页面使用）
export default app;