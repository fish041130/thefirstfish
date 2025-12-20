// 脚本文件的接口请求封装
// 引入axios（前端启动后会加载node_modules里的axios）
import axios from '../node_modules/axios/dist/axios.min.js';

// 创建axios实例，指向后端接口地址
const api = axios.create({
  baseURL: 'http://localhost:3000/api',
  timeout: 5000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// 请求拦截器：添加登录token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 响应拦截器：统一错误处理
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    alert(error.response?.data?.message || '请求失败，请检查后端是否启动！');
    return Promise.reject(error);
  }
);

// 导出所有接口
export default {
  // 用户相关
  user: {
    register: (data) => api.post('/users/register', data),
    login: (data) => api.post('/users/login', data),
    getInfo: () => api.get('/users/info')
  },
  // 线路相关
  route: {
    getRoutes: (params) => api.get('/routes', { params }),
    getRouteById: (id) => api.get(`/routes/${id}`)
  },
  // 订单相关
  order: {
    createOrder: (data) => api.post('/orders', data),
    getMyOrders: () => api.get('/orders/my'),
    refundOrder: (id) => api.put(`/orders/${id}/refund`),
    cancelOrder: (id) => api.put(`/orders/${id}/cancel`)
  }
};