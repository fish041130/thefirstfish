//管理员相关
const pool = require('../config/db');

// 获取所有线路（管理员）
exports.getRoutes = async (req, res) => {
  try {
    const [routes] = await pool.query('SELECT * FROM routes ORDER BY create_time DESC');
    res.json(routes);
  } catch (error) {
    res.status(500).json({ message: '获取线路失败', error: error.message });
  }
};

// 添加线路（管理员）
exports.addRoute = async (req, res) => {
  try {
    const { route_name, start_station, end_station, start_time, end_time, price_refundable, price_non_refundable, seat_count } = req.body;
    const remaining_seats = seat_count || 40;
    const [result] = await pool.query(
      `INSERT INTO routes (route_name, start_station, end_station, start_time, end_time, price_refundable, price_non_refundable, seat_count, remaining_seats)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [route_name, start_station, end_station, start_time, end_time, price_refundable, price_non_refundable, seat_count, remaining_seats]
    );
    res.status(201).json({ message: '线路添加成功', routeId: result.insertId });
  } catch (error) {
    res.status(500).json({ message: '添加线路失败', error: error.message });
  }
};

// 修改线路（管理员）
exports.updateRoute = async (req, res) => {
  try {
    const { id } = req.params;
    const { route_name, start_station, end_station, start_time, end_time, price_refundable, price_non_refundable, seat_count, remaining_seats } = req.body;
    const [result] = await pool.query(
      `UPDATE routes SET route_name=?, start_station=?, end_station=?, start_time=?, end_time=?, price_refundable=?, price_non_refundable=?, seat_count=?, remaining_seats=? WHERE id=?`,
      [route_name, start_station, end_station, start_time, end_time, price_refundable, price_non_refundable, seat_count, remaining_seats, id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: '线路不存在' });
    }
    res.json({ message: '线路修改成功' });
  } catch (error) {
    res.status(500).json({ message: '修改线路失败', error: error.message });
  }
};

// 删除线路（管理员）
exports.deleteRoute = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.query('DELETE FROM routes WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: '线路不存在' });
    }
    res.json({ message: '线路删除成功' });
  } catch (error) {
    res.status(500).json({ message: '删除线路失败', error: error.message });
  }
};

// 获取财务统计（管理员）
exports.getFinance = async (req, res) => {
  try {
    const [stats] = await pool.query('SELECT * FROM finance_stats ORDER BY month DESC');
    res.json(stats);
  } catch (error) {
    res.status(500).json({ message: '获取财务统计失败', error: error.message });
  }
};