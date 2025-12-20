const pool = require('../config/db');

// 查询线路（支持按出发站、终点站筛选）
exports.getRoutes = async (req, res) => {
  try {
    const { startStation, endStation } = req.query;
    let sql = 'SELECT * FROM routes WHERE 1=1';
    const params = [];
    
    if (startStation) {
      sql += ' AND start_station LIKE ?';
      params.push(`%${startStation}%`);
    }
    if (endStation) {
      sql += ' AND end_station LIKE ?';
      params.push(`%${endStation}%`);
    }
    
    const [routes] = await pool.query(sql, params);
    res.json(routes);
  } catch (error) {
    res.status(500).json({ message: '查询线路失败', error: error.message });
  }
};

// 根据ID查询线路（必须确保这个方法正确导出）
exports.getRouteById = async (req, res) => {
  try {
    const { id } = req.params; // 从URL参数获取id
    const [routes] = await pool.query('SELECT * FROM routes WHERE id = ?', [id]);
    if (routes.length === 0) {
      return res.status(404).json({ message: '线路不存在' });
    }
    res.json(routes[0]);
  } catch (error) {
    res.status(500).json({ message: '查询线路失败', error: error.message });
  }
};