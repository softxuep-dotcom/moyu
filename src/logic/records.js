// 个人战绩榜：每一天各留最好的 10 局，只存在本机存档里。只管数据，不碰绘图。
export const RECORD_KEEP = 10;

export function dayRecords(save, day) {
  const list = save.records && save.records[day];
  return Array.isArray(list) ? list : [];
}

// 过关后记一局。返回这一局在当天的名次（1 起），没进前 10 返回 0。
// 同分时先打出来的排前面。
export function addRecord(save, day, rec) {
  const list = dayRecords(save, day).slice();
  const score = Math.floor(rec.score);
  let at = list.findIndex(r => score > r.score);
  if (at < 0) at = list.length;
  if (at >= RECORD_KEEP) return 0;
  list.splice(at, 0, { score, stars: rec.stars, act: rec.act, time: rec.time });
  if (!save.records || typeof save.records !== 'object') save.records = {};
  save.records[day] = list.slice(0, RECORD_KEEP);
  return at + 1;
}

// 每天最高分加起来
export function bestTotal(save, days) {
  return days.reduce((n, day) => n + (dayRecords(save, day)[0]?.score || 0), 0);
}
