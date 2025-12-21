//优惠计算接口
// utils/discount.js
const { db } = require('../app');

// 计算提前购票天数（发车时间 - 当前购票时间）
const calculateAdvanceDays = (departureTime) => {
  const departDate = new Date(departureTime);
  const nowDate = new Date();
  const timeDiff = departDate - nowDate;
  const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
  return days < 0 ? 0 : days; // 负数（发车时间已过）则返回0
};

// 计算折扣（临时先写固定规则，后续对接管理员设置的规则表）
// 临时规则：提前3天以上购票9折，儿童/老人8折，周末购票9.5折
const calculateDiscount = async (params) => {
  const { routeId, buyQuantity, advanceDays, isChild, isElderly, departureTime } = params;
  
  // 1. 基础折扣1（默认无折扣）
  let discountRate = 1;
  
  // 2. 提前购票折扣
  if (advanceDays >= 3) discountRate = 0.9;
  
  // 3. 人群折扣（优先级更高）
  if (isChild || isElderly) discountRate = 0.8;
  
  // 4. 周末折扣
  const departDay = new Date(departureTime).getDay(); // 0=周日，6=周六
  if (departDay === 0 || departDay === 6) discountRate = 0.95;
  
  // 5. 购票数量折扣（买2张以上9.8折）
  if (buyQuantity >= 2) discountRate = Math.min(discountRate, 0.98); // 取最低折扣
  
  return discountRate;
};

module.exports = { calculateAdvanceDays, calculateDiscount };