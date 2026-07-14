/* دهکده جنگ — Village Wars — بخش ۱ تا ۵ */

const GRID_SIZE = 11;
const TILE = 50;
const FREE_STORAGE = 500;
const SAVE_KEY = 'villageWarsSave_v1';

const BUILDING_TYPES = {
  townhall: { id:'townhall', name:'دهکده مرکزی', emoji:'🏰', size:3, maxLevel:5,
    isTownHall:true, unlockTh:1, maxCount:1,
    baseCost:{gold:1000, elixir:1000}, costGrowth:2.6, baseTime:30, timeGrowth:2.6 },
  gold_mine: { id:'gold_mine', name:'معدن طلا', emoji:'⛏️', size:2, maxLevel:8,
    unlockTh:1, maxCountByTh:[2,3,4,5,6],
    baseCost:{elixir:150}, costGrowth:1.55, baseTime:8, timeGrowth:1.5,
    produce:{resource:'gold', baseRate:4, growth:1.42} },
  elixir_collector: { id:'elixir_collector', name:'برج الکسیر', emoji:'🧪', size:2, maxLevel:8,
    unlockTh:1, maxCountByTh:[2,3,4,5,6],
    baseCost:{gold:150}, costGrowth:1.55, baseTime:8, timeGrowth:1.5,
    produce:{resource:'elixir', baseRate:4, growth:1.42} },
  gold_storage: { id:'gold_storage', name:'انبار طلا', emoji:'💰', size:2, maxLevel:6,
    unlockTh:1, maxCountByTh:[1,2,2,3,3],
    baseCost:{gold:300}, costGrowth:1.7, baseTime:15, timeGrowth:1.5,
    storage:{resource:'gold', baseCap:1000, growth:1.6} },
  elixir_storage: { id:'elixir_storage', name:'انبار الکسیر', emoji:'🧫', size:2, maxLevel:6,
    unlockTh:1, maxCountByTh:[1,2,2,3,3],
    baseCost:{elixir:300}, costGrowth:1.7, baseTime:15, timeGrowth:1.5,
    storage:{resource:'elixir', baseCap:1000, growth:1.6} },
  cannon: { id:'cannon', name:'توپخانه', emoji:'🗼', size:2, maxLevel:6,
    unlockTh:1, maxCountByTh:[2,2,3,3,4],
    baseCost:{gold:250}, costGrowth:1.6, baseTime:20, timeGrowth:1.5,
    defense:{baseDamage:8, growth:1.35} },
  archer_tower: { id:'archer_tower', name:'برج کمانداران', emoji:'🏹', size:2, maxLevel:6,
    unlockTh:2, maxCountByTh:[0,1,2,3,4],
    baseCost:{elixir:400}, costGrowth:1.6, baseTime:25, timeGrowth:1.5,
    defense:{baseDamage:10, growth:1.35} },
  barracks: { id:'barracks', name:'پادگان', emoji:'⚔️', size:3, maxLevel:4,
    unlockTh:1, maxCountByTh:[1,1,2,2,2],
    baseCost:{gold:200, elixir:200}, costGrowth:1.8, baseTime:20, timeGrowth:1.6,
    armyCapacity:{base:10, growth:1.5} },
  wall: { id:'wall', name:'دیوار', emoji:'🧱', size:1, maxLevel:6,
    unlockTh:1, maxCountByTh:[30,40,50,60,80],
    baseCost:{gold:50}, costGrowth:1.4, baseTime:2, timeGrowth:1.2,
    defense:{baseDamage:0, growth:1} }
};

const TROOP_TYPES = {
  barbarian: { id:'barbarian', name:'بربر', emoji:'🗡️', cost:{elixir:25}, capacity:1, power:5 },
  archer:    { id:'archer',    name:'کماندار', emoji:'🏹', cost:{elixir:40}, capacity:1, power:4 },
  giant:     { id:'giant',     name:'غول', emoji:'🦍', cost:{elixir:150}, capacity:5, power:22 },
  wizard:    { id:'wizard',    name:'جادوگر', emoji:'🧙', cost:{elixir:200}, capacity:4, power:26 }
};

let state = null;
let selectedBuildType = null;
let selectedBuildingId = null;
let hoverTile = null;
let nextBuildingUid = 1;

function createNewGame() {
  const gs = {
    resources: { gold: 800, elixir: 800, gems: 50 },
    buildings: [],
    army: { barbarian: 0, archer: 0, giant: 0, wizard: 0 },
    lastTick: Date.now()
  };
  const center = Math.floor((GRID_SIZE - BUILDING_TYPES.townhall.size) / 2);
  gs.buildings.push(makeBuilding('townhall', center, center, 1));
  return gs;
}

function makeBuilding(typeId, x, y, level) {
  return { uid: nextBuildingUid++, type: typeId, x, y, level: level || 0,
    timer: null, investedGold: 0, investedElixir: 0 };
}

function typeOf(b) { return BUILDING_TYPES[b.type]; }

function costForLevel(type, level) {
  const mult = Math.pow(type.costGrowth, level - 1);
  const cost = {};
  for (const k in type.baseCost) cost[k] = Math.round(type.baseCost[k] * mult / 5) * 5;
  return cost;
}
function timeForLevel(type, level) {
  return Math.max(1, Math.round(type.baseTime * Math.pow(type.timeGrowth, level - 1)));
}
function produceRateForLevel(type, level) {
  if (!type.produce) return 0;
  return +(type.produce.baseRate * Math.pow(type.produce.growth, level - 1)).toFixed(2);
}
function storageCapForLevel(type, level) {
  if (!type.storage) return 0;
  return Math.round(type.storage.baseCap * Math.pow(type.storage.growth, level - 1) / 50) * 50;
}
function defenseDamageForLevel(type, level) {
  if (!type.defense) return 0;
  return Math.round(type.defense.baseDamage * Math.pow(type.defense.growth, level - 1));
}
function armyCapForLevel(type, level) {
  if (!type.armyCapacity) return 0;
  return Math.round(type.armyCapacity.base * Math.pow(type.armyCapacity.growth, level - 1));
}
function getTownHall() { return state.buildings.find(b => b.type === 'townhall'); }
function getThLevel() { const th = getTownHall(); return th ? Math.max(1, th.level) : 1; }
function maxCountFor(type) {
  if (type.isTownHall) return type.maxCount;
  const idx = Math.min(getThLevel(), type.maxCountByTh.length) - 1;
  return type.maxCountByTh[Math.max(0, idx)];
}
function countOfType(id) { return state.buildings.filter(b => b.type === id).length; }

function totalStorageCap(resource) {
  let cap = FREE_STORAGE;
  for (const b of state.buildings) {
    const t = typeOf(b);
    if (t.storage && t.storage.resource === resource && b.level > 0) cap += storageCapForLevel(t, b.level);
  }
  return cap;
}
function totalProduceRate(resource) {
  let rate = 0;
  for (const b of state.buildings) {
    const t = typeOf(b);
    if (t.produce && t.produce.resource === resource && b.level > 0) rate += produceRateForLevel(t, b.level);
  }
  return rate;
}
function totalArmyCapacity() {
  let cap = 0;
  for (const b of state.buildings) { const t = typeOf(b); if (t.armyCapacity && b.level > 0) cap += armyCapForLevel(t, b.level); }
  return cap;
}
function usedArmyCapacity() {
  let used = 0;
  for (const k in state.army) used += state.army[k] * TROOP_TYPES[k].capacity;
  return used;
}
function totalArmyPower() {
  let p = 0;
  for (const k in state.army) p += state.army[k] * TROOP_TYPES[k].power;
  return p;
}

function formatNum(n) {
  n = Math.floor(n);
  if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
}
function formatTime(seconds) {
  seconds = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  return `${m}:${String(s).padStart(2,'0')}`;
}

function saveGame() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ state, nextBuildingUid })); } catch (e) {}
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.state) return false;
    state = parsed.state;
    nextBuildingUid = parsed.nextBuildingUid || 1;
    state.lastTick = Date.now();
    return true;
  } catch (e) { return false; }
}
function resetGame() {
  localStorage.removeItem(SAVE_KEY);
  state = createNewGame();
  selectedBuildType = null;
  selectedBuildingId = null;
  saveGame();
  refreshAll();
}
const canvas = document.getElementById('villageCanvas');
const ctx = canvas.getContext('2d');
canvas.width = GRID_SIZE * TILE;
canvas.height = GRID_SIZE * TILE;

const goldValueEl = document.getElementById('goldValue');
const goldFillEl = document.getElementById('goldFill');
const elixirValueEl = document.getElementById('elixirValue');
const elixirFillEl = document.getElementById('elixirFill');
const gemValueEl = document.getElementById('gemValue');
const thLevelLabel = document.getElementById('thLevelLabel');
const buildingList = document.getElementById('buildingList');
const armyList = document.getElementById('armyList');
const armyCapUsedEl = document.getElementById('armyCapUsed');
const armyCapMaxEl = document.getElementById('armyCapMax');
const infoPanel = document.getElementById('buildingInfoPanel');
const infoEmoji = document.getElementById('infoEmoji');
const infoName = document.getElementById('infoName');
const infoLevel = document.getElementById('infoLevel');
const infoStats = document.getElementById('infoStats');
const upgradeBtn = document.getElementById('upgradeBtn');
const sellBtn = document.getElementById('sellBtn');
const upgradeProgress = document.getElementById('upgradeProgress');
const upgradeProgressFill = document.getElementById('upgradeProgressFill');
const upgradeTimeLabel = document.getElementById('upgradeTimeLabel');
const toastLayer = document.getElementById('toastLayer');
const messageModal = document.getElementById('messageModal');
const messageText = document.getElementById('messageText');

function tileColor(gx, gy) { return (gx + gy) % 2 === 0 ? '#3c6d48' : '#356339'; }

function drawGrid() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let gy = 0; gy < GRID_SIZE; gy++)
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      ctx.fillStyle = tileColor(gx, gy);
      ctx.fillRect(gx * TILE, gy * TILE, TILE, TILE);
    }
  for (const b of state.buildings) drawBuilding(b);
  if (selectedBuildType && hoverTile) drawGhostPreview();
}

function drawBuilding(b) {
  const t = typeOf(b);
  const px = b.x * TILE, py = b.y * TILE, size = t.size * TILE;
  const underConstruction = b.level === 0;

  ctx.fillStyle = underConstruction ? 'rgba(120,90,50,0.55)' : '#8a5a34';
  roundRect(px + 3, py + 3, size - 6, size - 6, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
  roundRect(px + 3, py + 3, size - 6, size - 6, 8); ctx.stroke();

  ctx.font = `${Math.min(size * 0.5, 34)}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.globalAlpha = underConstruction ? 0.4 : 1;
  ctx.fillText(t.emoji, px + size / 2, py + size / 2);
  ctx.globalAlpha = 1;

  if (b.level > 0) {
    ctx.fillStyle = '#f2b53c';
    ctx.beginPath(); ctx.arc(px + size - 10, py + 12, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3d2717'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#2b1d12'; ctx.font = 'bold 11px sans-serif';
    ctx.fillText(b.level, px + size - 10, py + 13);
  }
  if (b.timer) {
    const pct = Math.min(1, (Date.now() - b.timer.startTime) / (b.timer.endTime - b.timer.startTime));
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(px + 6, py + size - 10, size - 12, 6);
    ctx.fillStyle = '#a45ee5'; ctx.fillRect(px + 6, py + size - 10, (size - 12) * pct, 6);
  }
  if (b.uid === selectedBuildingId) {
    ctx.strokeStyle = '#f2b53c'; ctx.lineWidth = 3;
    roundRect(px + 2, py + 2, size - 4, size - 4, 9); ctx.stroke();
  }
}

function drawGhostPreview() {
  const t = BUILDING_TYPES[selectedBuildType];
  const size = t.size;
  const gx = Math.max(0, Math.min(GRID_SIZE - size, hoverTile.x));
  const gy = Math.max(0, Math.min(GRID_SIZE - size, hoverTile.y));
  const valid = isAreaFree(gx, gy, size, null) && canAfford(costForLevel(t, 1)) && countOfType(selectedBuildType) < maxCountFor(t);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = valid ? '#3fbf5f' : '#d9482f';
  ctx.fillRect(gx * TILE, gy * TILE, size * TILE, size * TILE);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = valid ? '#2c9142' : '#9c2c19'; ctx.lineWidth = 3;
  ctx.strokeRect(gx * TILE + 1, gy * TILE + 1, size * TILE - 2, size * TILE - 2);
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function eventToTile(evt) {
  const rect = canvas.getBoundingClientRect();
  const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
  const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
  const scaleX = canvas.width / rect.width, scaleY = canvas.height / rect.height;
  return {
    x: Math.floor(((clientX - rect.left) * scaleX) / TILE),
    y: Math.floor(((clientY - rect.top) * scaleY) / TILE)
  };
}

canvas.addEventListener('mousemove', e => { hoverTile = eventToTile(e); });
canvas.addEventListener('mouseleave', () => { hoverTile = null; });
canvas.addEventListener('click', e => {
  const tile = eventToTile(e);
  if (selectedBuildType) tryPlaceBuilding(selectedBuildType, tile.x, tile.y);
  else {
    const b = buildingAtTile(tile.x, tile.y);
    if (b) openBuildingInfo(b.uid); else closeBuildingInfo();
  }
});

function buildingAtTile(gx, gy) {
  return state.buildings.find(b => {
    const t = typeOf(b);
    return gx >= b.x && gx < b.x + t.size && gy >= b.y && gy < b.y + t.size;
  });
}
function isAreaFree(x, y, size, excludeUid) {
  if (x < 0 || y < 0 || x + size > GRID_SIZE || y + size > GRID_SIZE) return false;
  for (const b of state.buildings) {
    if (b.uid === excludeUid) continue;
    const t = typeOf(b);
    if (x < b.x + t.size && x + size > b.x && y < b.y + t.size && y + size > b.y) return false;
  }
  return true;
}
function canAfford(cost) { for (const k in cost) if ((state.resources[k]||0) < cost[k]) return false; return true; }
function pay(cost) { for (const k in cost) state.resources[k] -= cost[k]; }
function refundToCap(resource, amount) {
  const cap = totalStorageCap(resource);
  state.resources[resource] = Math.min(cap, state.resources[resource] + amount);
}

function tryPlaceBuilding(typeId, gx, gy) {
  const t = BUILDING_TYPES[typeId];
  const x = Math.max(0, Math.min(GRID_SIZE - t.size, gx));
  const y = Math.max(0, Math.min(GRID_SIZE - t.size, gy));
  if (countOfType(typeId) >= maxCountFor(t)) { showMessage('برای ساخت بیشتر این ساختمان، دهکده مرکزی را ارتقا بده.'); return; }
  if (!isAreaFree(x, y, t.size, null)) { showMessage('این محل برای ساخت مناسب نیست.'); return; }
  const cost = costForLevel(t, 1);
  if (!canAfford(cost)) { showMessage('منابع کافی نداری.'); return; }
  pay(cost);
  const b = makeBuilding(typeId, x, y, 0);
  b.investedGold += cost.gold || 0; b.investedElixir += cost.elixir || 0;
  const dur = timeForLevel(t, 1) * 1000;
  b.timer = { startTime: Date.now(), endTime: Date.now() + dur, targetLevel: 1 };
  state.buildings.push(b);
  selectedBuildType = null;
  renderBuildingList();
  toast(`ساخت «${t.name}» آغاز شد`);
  saveGame();
}

function startUpgrade(building) {
  const t = typeOf(building), nextLevel = building.level + 1;
  if (nextLevel > t.maxLevel) return;
  const cost = costForLevel(t, nextLevel);
  if (!canAfford(cost)) { showMessage('منابع کافی برای ارتقا نداری.'); return; }
  pay(cost);
  building.investedGold += cost.gold || 0; building.investedElixir += cost.elixir || 0;
  const dur = timeForLevel(t, nextLevel) * 1000;
  building.timer = { startTime: Date.now(), endTime: Date.now() + dur, targetLevel: nextLevel };
  toast(`ارتقای «${t.name}» آغاز شد`);
  renderBuildingInfo(building);
  saveGame();
}

function sellBuilding(building) {
  const t = typeOf(building);
  if (t.isTownHall) return;
  refundToCap('gold', Math.round((building.investedGold||0) * 0.5));
  refundToCap('elixir', Math.round((building.investedElixir||0) * 0.5));
  state.buildings = state.buildings.filter(b => b.uid !== building.uid);
  closeBuildingInfo(); renderBuildingList();
  toast('ساختمان فروخته شد');
  saveGame();
}

function renderBuildingList() {
  buildingList.innerHTML = '';
  const thLevel = getThLevel();
  for (const id in BUILDING_TYPES) {
    const t = BUILDING_TYPES[id];
    if (t.isTownHall || thLevel < t.unlockTh) continue;
    const count = countOfType(id), max = maxCountFor(t), cost = costForLevel(t, 1);
    const atMax = count >= max, affordable = canAfford(cost);
    const card = document.createElement('button');
    card.className = 'build-card' + (atMax || !affordable ? ' disabled' : '') + (selectedBuildType === id ? ' selected' : '');
    card.innerHTML = `<span class="build-card-emoji">${t.emoji}</span>
      <span class="build-card-body">
        <span class="build-card-name">${t.name}</span>
        <span class="build-card-cost">${costLabel(cost)}</span>
        <span class="build-card-count">${count}/${max}</span>
      </span>`;
    card.disabled = atMax;
    card.addEventListener('click', () => {
      if (atMax) return;
      selectedBuildType = (selectedBuildType === id) ? null : id;
      closeBuildingInfo(); renderBuildingList();
    });
    buildingList.appendChild(card);
  }
}
function costLabel(cost) {
  const parts = [];
  if (cost.gold) parts.push(`💰${formatNum(cost.gold)}`);
  if (cost.elixir) parts.push(`🧪${formatNum(cost.elixir)}`);
  return parts.join(' ');
}

function openBuildingInfo(uid) {
  selectedBuildType = null; selectedBuildingId = uid;
  const b = state.buildings.find(x => x.uid === uid);
  if (b) renderBuildingInfo(b);
}
function closeBuildingInfo() { selectedBuildingId = null; infoPanel.classList.add('hidden'); }

function renderBuildingInfo(b) {
  const t = typeOf(b);
  infoPanel.classList.remove('hidden');
  infoEmoji.textContent = t.emoji;
  infoName.textContent = t.name;
  infoLevel.textContent = b.level === 0 ? 'در حال ساخت...' : `سطح ${b.level} از ${t.maxLevel}`;
  infoStats.innerHTML = '';
  const stats = [];
  if (t.produce && b.level > 0) stats.push(`⚡ تولید: ${produceRateForLevel(t, b.level)}/ثانیه`);
  if (t.storage && b.level > 0) stats.push(`📦 ظرفیت: ${formatNum(storageCapForLevel(t, b.level))}`);
  if (t.defense && t.defense.baseDamage > 0 && b.level > 0) stats.push(`💥 آسیب: ${defenseDamageForLevel(t, b.level)}`);
  if (t.armyCapacity && b.level > 0) stats.push(`👥 ظرفیت سپاه: ${armyCapForLevel(t, b.level)}`);
  for (const s of stats) { const chip = document.createElement('span'); chip.className='info-stat'; chip.textContent=s; infoStats.appendChild(chip); }

  const isUpgrading = !!b.timer;
  if (isUpgrading) {
    upgradeBtn.classList.add('hidden'); sellBtn.classList.add('hidden'); upgradeProgress.classList.remove('hidden');
  } else if (b.level >= t.maxLevel) {
    upgradeBtn.textContent = 'حداکثر سطح ✔'; upgradeBtn.disabled = true;
    upgradeBtn.classList.remove('hidden'); sellBtn.classList.toggle('hidden', t.isTownHall);
    upgradeProgress.classList.add('hidden');
  } else {
    const nextLevel = b.level + 1, cost = costForLevel(t, nextLevel);
    upgradeBtn.textContent = `ارتقا به سطح ${nextLevel} — ${costLabel(cost)}`;
    upgradeBtn.disabled = !canAfford(cost);
    upgradeBtn.classList.remove('hidden'); sellBtn.classList.toggle('hidden', t.isTownHall);
    upgradeProgress.classList.add('hidden');
  }
  upgradeBtn.onclick = () => startUpgrade(b);
  sellBtn.onclick = () => sellBuilding(b);
}

function toast(msg) {
  const el = document.createElement('div'); el.className='toast'; el.textContent=msg;
  toastLayer.appendChild(el); setTimeout(() => el.remove(), 2000);
}
function showMessage(msg) { messageText.textContent = msg; messageModal.classList.remove('hidden'); }
function renderArmyList() {
  armyList.innerHTML = '';
  const used = usedArmyCapacity(), max = totalArmyCapacity();
  armyCapUsedEl.textContent = used; armyCapMaxEl.textContent = max;
  if (max === 0) {
    const p = document.createElement('p'); p.className='army-hint';
    p.textContent = 'ابتدا یک «پادگان» بساز تا بتوانی سرباز آموزش دهی.';
    armyList.appendChild(p); return;
  }
  for (const id in TROOP_TYPES) {
    const tr = TROOP_TYPES[id];
    const affordable = canAfford(tr.cost) && (used + tr.capacity <= max);
    const card = document.createElement('button');
    card.className = 'build-card' + (affordable ? '' : ' disabled');
    card.innerHTML = `<span class="build-card-emoji">${tr.emoji}</span>
      <span class="build-card-body">
        <span class="build-card-name">${tr.name} (قدرت ${tr.power})</span>
        <span class="build-card-cost">${costLabel(tr.cost)} · ظرفیت ${tr.capacity}</span>
        <span class="build-card-count">در سپاه: ${state.army[id]}</span>
      </span>`;
    card.disabled = !affordable;
    card.addEventListener('click', () => buyTroop(id));
    armyList.appendChild(card);
  }
}
function buyTroop(id) {
  const tr = TROOP_TYPES[id], used = usedArmyCapacity(), max = totalArmyCapacity();
  if (used + tr.capacity > max) { showMessage('ظرفیت سپاه کافی نیست.'); return; }
  if (!canAfford(tr.cost)) { showMessage('الکسیر کافی نداری.'); return; }
  pay(tr.cost); state.army[id]++;
  renderArmyList(); renderResourceBar(); saveGame();
}

const attackModal = document.getElementById('attackModal');
const enemyCanvas = document.getElementById('enemyCanvas');
const enemyCtx = enemyCanvas.getContext('2d');
enemyCanvas.width = GRID_SIZE * TILE; enemyCanvas.height = GRID_SIZE * TILE;
const battleTroopsEl = document.getElementById('battleTroops');
const resultModal = document.getElementById('resultModal');
const resultStars = document.getElementById('resultStars');
const resultTitle = document.getElementById('resultTitle');
const resultLoot = document.getElementById('resultLoot');
let currentEnemy = null;

function generateEnemyBase() {
  const thLevel = Math.max(1, Math.min(5, getThLevel() + (Math.floor(Math.random()*3)-1)));
  const buildings = [];
  const center = Math.floor((GRID_SIZE - 3) / 2);
  buildings.push({ x:center, y:center, size:3, emoji:'🏰' });
  const defenseCount = 3 + thLevel;
  let defenseTotal = 0;
  const occupied = (x,y,size) => buildings.some(bd => x < bd.x+bd.size && x+size > bd.x && y < bd.y+bd.size && y+size > bd.y);
  for (let i=0; i<defenseCount; i++) {
    const emoji = Math.random() < 0.5 ? '🗼' : '🏹';
    let placed=false, tries=0;
    while (!placed && tries<30) {
      tries++;
      const x = Math.floor(Math.random()*(GRID_SIZE-2)), y = Math.floor(Math.random()*(GRID_SIZE-2));
      if (!occupied(x,y,2)) {
        buildings.push({x,y,size:2,emoji});
        defenseTotal += Math.round(8*Math.pow(1.35, thLevel-1)*(0.85+Math.random()*0.3));
        placed = true;
      }
    }
  }
  for (let i=0;i<10;i++) {
    const x=Math.floor(Math.random()*GRID_SIZE), y=Math.floor(Math.random()*GRID_SIZE);
    if (!occupied(x,y,1)) buildings.push({x,y,size:1,emoji:'🧱'});
  }
  const lootGold = Math.round(300*Math.pow(1.6, thLevel-1)*(0.8+Math.random()*0.4));
  const lootElixir = Math.round(300*Math.pow(1.6, thLevel-1)*(0.8+Math.random()*0.4));
  return { thLevel, buildings, defenseTotal: defenseTotal+20, lootGold, lootElixir };
}

function drawEnemyBase() {
  enemyCtx.clearRect(0,0,enemyCanvas.width, enemyCanvas.height);
  for (let gy=0; gy<GRID_SIZE; gy++)
    for (let gx=0; gx<GRID_SIZE; gx++) {
      enemyCtx.fillStyle = (gx+gy)%2===0 ? '#5a3a2c' : '#4e3226';
      enemyCtx.fillRect(gx*TILE, gy*TILE, TILE, TILE);
    }
  for (const bd of currentEnemy.buildings) {
    const px=bd.x*TILE, py=bd.y*TILE, size=bd.size*TILE;
    enemyCtx.fillStyle = '#3d2717';
    roundRect2(enemyCtx, px+2, py+2, size-4, size-4, 6); enemyCtx.fill();
    enemyCtx.font = `${Math.min(size*0.55,30)}px sans-serif`;
    enemyCtx.textAlign='center'; enemyCtx.textBaseline='middle';
    enemyCtx.fillText(bd.emoji, px+size/2, py+size/2);
  }
}
function roundRect2(c,x,y,w,h,r) {
  c.beginPath(); c.moveTo(x+r,y);
  c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r);
  c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath();
}

function openAttack() {
  if (usedArmyCapacity() === 0) { showMessage('ابتدا از تب «سربازان» چند سرباز آموزش بده.'); return; }
  currentEnemy = generateEnemyBase();
  drawEnemyBase();
  battleTroopsEl.innerHTML = '';
  for (const id in state.army) {
    if (state.army[id]===0) continue;
    const chip=document.createElement('span'); chip.className='battle-troop-chip';
    chip.textContent = `${TROOP_TYPES[id].emoji} ${state.army[id]}`;
    battleTroopsEl.appendChild(chip);
  }
  attackModal.classList.remove('hidden');
}

function simulateBattle() {
  const armyPower = totalArmyPower() * (0.9 + Math.random()*0.25);
  const destruction = Math.max(0, Math.min(1, armyPower / (currentEnemy.defenseTotal * 1.15)));
  let stars = 0;
  if (destruction>=1) stars=3; else if (destruction>=0.7) stars=2; else if (destruction>=0.4) stars=1;
  const lootGold = Math.round(currentEnemy.lootGold*destruction);
  const lootElixir = Math.round(currentEnemy.lootElixir*destruction);
  refundToCap('gold', lootGold); refundToCap('elixir', lootElixir);
  for (const id in state.army) state.army[id]=0;
  attackModal.classList.add('hidden');
  resultStars.textContent = '⭐'.repeat(stars) + '☆'.repeat(3-stars);
  resultTitle.textContent = stars>0 ? 'پیروزی در نبرد!' : 'شکست در نبرد';
  resultLoot.innerHTML = `<span>💰 ${formatNum(lootGold)}</span><span>🧪 ${formatNum(lootElixir)}</span>`;
  resultModal.classList.remove('hidden');
  renderArmyList(); renderResourceBar(); saveGame();
}

function renderResourceBar() {
  goldValueEl.textContent = formatNum(state.resources.gold);
  elixirValueEl.textContent = formatNum(state.resources.elixir);
  gemValueEl.textContent = formatNum(state.resources.gems);
  goldFillEl.style.width = Math.min(100, (state.resources.gold/totalStorageCap('gold'))*100)+'%';
  elixirFillEl.style.width = Math.min(100, (state.resources.elixir/totalStorageCap('elixir'))*100)+'%';
  thLevelLabel.textContent = `سطح ${getThLevel()}`;
}
function updateResources(deltaSec) {
  const goldRate = totalProduceRate('gold'), elixirRate = totalProduceRate('elixir');
  state.resources.gold = Math.min(totalStorageCap('gold'), state.resources.gold + goldRate*deltaSec);
  state.resources.elixir = Math.min(totalStorageCap('elixir'), state.resources.elixir + elixirRate*deltaSec);
}
function checkTimers(now) {
  let changed = false;
  for (const b of state.buildings) {
    if (b.timer && now >= b.timer.endTime) {
      b.level = b.timer.targetLevel; b.timer = null; changed = true;
      toast(`«${typeOf(b).name}» به سطح ${b.level} رسید!`);
    }
  }
  if (changed) {
    renderBuildingList();
    if (selectedBuildingId) { const b = state.buildings.find(x=>x.uid===selectedBuildingId); if (b) renderBuildingInfo(b); }
  }
}

let lastSave = Date.now();
function gameLoop() {
  const now = Date.now();
  const deltaSec = Math.min(5, (now - state.lastTick)/1000);
  state.lastTick = now;
  updateResources(deltaSec);
  checkTimers(now);
  renderResourceBar();
  drawGrid();
  if (selectedBuildingId && !upgradeProgress.classList.contains('hidden')) {
    const b = state.buildings.find(x=>x.uid===selectedBuildingId);
    if (b && b.timer) {
      const pct = Math.min(1, (now-b.timer.startTime)/(b.timer.endTime-b.timer.startTime));
      upgradeProgressFill.style.width = (pct*100)+'%';
      upgradeTimeLabel.textContent = formatTime((b.timer.endTime-now)/1000);
    }
  }
  if (now - lastSave > 4000) { saveGame(); lastSave = now; }
  requestAnimationFrame(gameLoop);
}
function refreshAll() {
  renderResourceBar(); renderBuildingList(); renderArmyList(); drawGrid(); closeBuildingInfo();
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c=>c.classList.add('hidden'));
    btn.classList.add('active');
    document.getElementById('tab-'+btn.dataset.tab).classList.remove('hidden');
  });
});
document.getElementById('closeInfoPanel').addEventListener('click', closeBuildingInfo);
document.getElementById('attackBtn').addEventListener('click', openAttack);
document.getElementById('autoAttackBtn').addEventListener('click', simulateBattle);
document.getElementById('retreatBtn').addEventListener('click', () => attackModal.classList.add('hidden'));
document.getElementById('resultCloseBtn').addEventListener('click', () => resultModal.classList.add('hidden'));
document.getElementById('messageCloseBtn').addEventListener('click', () => messageModal.classList.add('hidden'));
document.getElementById('resetBtn').addEventListener('click', () => {
  messageText.textContent = 'آیا مطمئنی می‌خواهی دهکده را از نو بسازی؟ این کار قابل بازگشت نیست.';
  messageModal.classList.remove('hidden');
  const confirmHandler = () => { resetGame(); document.getElementById('messageCloseBtn').removeEventListener('click', confirmHandler); };
  document.getElementById('messageCloseBtn').addEventListener('click', confirmHandler, { once: true });
});
document.addEventListener('keydown', e => {
  if (e.key==='Escape') { selectedBuildType=null; closeBuildingInfo(); renderBuildingList(); }
});
window.addEventListener('beforeunload', saveGame);

function initGame() {
  if (!loadGame()) state = createNewGame();
  refreshAll();
  requestAnimationFrame(gameLoop);
}
window.addEventListener('DOMContentLoaded', () => {
  initGame();
  setTimeout(() => {
    document.getElementById('loading-screen').classList.add('hidden');
    document.getElementById('game-root').classList.remove('hidden');
  }, 1200);
});
