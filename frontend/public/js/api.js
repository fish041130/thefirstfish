// 脚本文件的接口请求封装
// 移除ES6模块化语法（浏览器不支持），改用全局变量
// 依赖前端通过CDN引入axios（不在此文件导入）
if (!window.axios) {
  alert('请先引入axios！');
  throw new Error('axios is not defined');
}

// 创建axios实例，指向后端接口地址
const apiInstance = axios.create({
  baseURL: 'http://localhost:3000/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// 请求拦截器：添加登录token（兼容用户/管理员Token）
apiInstance.interceptors.request.use(
  (config) => {
    // 保留原有token逻辑（兼容旧版），新增角色区分的Token逻辑
    let token = localStorage.getItem('token');
    // 优先使用角色专属Token（管理员/adminToken，用户/userToken）
    if (localStorage.getItem('role') === 'admin' && localStorage.getItem('adminToken')) {
      token = localStorage.getItem('adminToken');
    } else if (localStorage.getItem('role') === 'user' && localStorage.getItem('userToken')) {
      token = localStorage.getItem('userToken');
    }
    
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 响应拦截器：统一错误处理（保留原有逻辑）
apiInstance.interceptors.response.use(
  (response) => response.data,
  (error) => {
    // ========== 仅新增：更精准的错误提示 ==========
    const errMsg = error.response?.data?.message || 
                   (error.message === 'Network Error' ? '后端服务未启动，请检查端口3000' : '请求失败');
    alert(errMsg);
    return Promise.reject(error);
  }
);

// 挂载到window全局，解决「api is not defined」
window.api = {
  // ========== 修复：用户接口路径错误（/pages → /users） ==========
  // 用户相关
  user: {
    register: (data) => apiInstance.post('/users/register', data),
    login: (data) => apiInstance.post('/users/login', data),
    getInfo: () => apiInstance.get('/users/info')
  },
  // 线路相关（不变）
  route: {
    getRoutes: (params) => apiInstance.get('/routes', { params }),
    getRouteById: (id) => apiInstance.get(`/routes/${id}`)
  },
  // 订单相关（不变）
  order: {
    createOrder: (data) => apiInstance.post('/orders', data),
    getMyOrders: () => apiInstance.get('/orders/my'),
    refundOrder: (id) => apiInstance.put(`/orders/${id}/refund`),
    cancelOrder: (id) => apiInstance.put(`/orders/${id}/cancel`)
  },

  // ========== 管理员相关接口（完全保留，仅补充注册接口） ==========
  admin: {
    // 管理员登录/注册（补充注册接口）
    login: (data) => apiInstance.post('/admin/login', data),
    register: (data) => apiInstance.post('/admin/register', data),
    // 线路管理
    getRoutes: () => apiInstance.get('/admin/routes'),
    addRoute: (data) => apiInstance.post('/admin/routes', data),
    editRoute: (id, data) => apiInstance.put(`/admin/routes/${id}`, data),
    deleteRoute: (id) => apiInstance.delete(`/admin/routes/${id}`),
    // 优惠规则管理
    getDiscountRules: () => apiInstance.get('/admin/discount-rules'),
    addDiscountRule: (data) => apiInstance.post('/admin/discount-rules', data),
    editDiscountRule: (id, data) => apiInstance.put(`/admin/discount-rules/${id}`, data),
    deleteDiscountRule: (id) => apiInstance.delete(`/admin/discount-rules/${id}`),
    // 车票统计（不变）
    statisticsTickets: (data) => apiInstance.post('/admin/tickets/statistics', data),
    exportTicketsExcel: (data) => apiInstance.post('/admin/tickets/export-excel', data),
    exportTicketsPDF: (data) => apiInstance.post('/admin/tickets/export-pdf', data),
    // 财务结算
    createSettlement: (data) => apiInstance.post('/admin/financial/settlement', data),
    getSettlements: () => apiInstance.get('/admin/financial/settlement'),
    getSettlementDetail: (id) => apiInstance.get(`/admin/financial/settlement/${id}`)
  },
  // ========== 新增：统一注册接口（保留） ==========
  auth: {
    register: (data) => apiInstance.post('/auth/register', data)
  }
};