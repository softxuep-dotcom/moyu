const rows = [
  ['plant','a',20,1], ['shiba','a',60,7], ['lucky','a',100,13], ['cup','a',150,25], ['cat','a',250,31],
  ['jar','b',30,1], ['calendar','b',50,7], ['cube','b',60,19], ['fan','c',70,7], ['reeds','c',80,19],
  ['pink','case',20,1,'#E99CA7'], ['mint','case',20,1,'#94CCB6'], ['cream','case',20,1,'#F1D491'], ['blue','case',20,1,'#94BDD4'],
  ['paw','charm',60,7], ['ears','charm',90,13], ['note','note',20,1,'#FFE69D'], ['sage','sheet',30,1,'#A6CFB2'],
  ['rose','sheet',30,1,'#E6BBC8'], ['cloud','sticker',50,13],
];
export const catalog = rows.map(([id, slot, price, day, color]) => ({ id, slot, price, day, color }));
export const itemById = Object.fromEntries(catalog.map(item => [item.id, item]));
export const teaDays = [7,11,15,20,24,29,33]; // 第 36 天是最后一关，不放茶歇
export const decorPath = id => 'assets/decor-' + id + '.png';
export const petVideos = [0,1,2].map(i => 'assets/pet-' + i + '.jpg');
export function recommend(save) {
  const items = catalog.filter(i => i.day <= save.unlocked && !save.owned[i.id]).sort((a,b) => a.price-b.price);
  return items.find(i => i.price <= save.coins) || items.find(i => i.id === save.wish) || items[0];
}
export function purchase(save, id) {
  const i = itemById[id];
  if (!i || i.day > save.unlocked || (!save.owned[id] && save.coins < i.price)) return false;
  if (!save.owned[id]) { save.coins -= i.price; save.owned[id] = true; }
  save.equip[i.slot] = id;
  return true;
}
