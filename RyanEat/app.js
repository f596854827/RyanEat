
'use strict';

const cats = ['鸡肉', '猪肉', '牛肉', '羊肉', '海鲜', '素菜', '其他'];
const tabs = ['今天菜单', '今天吃啥', '恰饭记录', '添加菜品'];
const icons = ['🍽️', '🥘', '📅', '➕'];

const app = document.querySelector('#app');
const nav = document.querySelector('#nav');
const modal = document.querySelector('#modal');

let data = { foods: [], mealRecords: {} };
let tab = 0;
let filter = '全部';
let mode = 'add';
let selected = new Date();
let month = new Date();
let seen = new Set();
let seenDay = '';
let photo = null;
let chosen = new Set();
let editing = null;
let busy = false;
let importType = 'foods';

// ============================
// 菜品名称统一比较
// ============================

function normalizeName(name) {
    return name.trim().toLowerCase();
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[c]));

const key = d =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const shift = (d, n) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

const today = () => key(new Date());

const ids = k => data.mealRecords[k] || [];

const foods = k =>
    ids(k).map(id => data.foods.find(f => f.id === id)).filter(Boolean);

const safePhoto = s =>
    typeof s === 'string' &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)
        ? s
        : '';

// ============================
// 保存数据库
// ============================

async function commit(next) {

    if (busy) return false;

    busy = true;

    try {

        await saveData(next);

        data = next;

        render();

        return true;

    } catch (e) {

        alert('保存失败，请检查存储空间。');

        return false;

    } finally {

        busy = false;
    }
}

// ============================
// 菜品卡片
// ============================

function row(f, action = '', label = '', disabled = false) {

    return `
        <div class="card food">

            ${
                safePhoto(f.imageData)
                    ? `<img src="${safePhoto(f.imageData)}" alt="">`
                    : '<div class="placeholder">🍴</div>'
            }

            <div class="info">

                <strong>${esc(f.name)}</strong>

                <div class="muted">
                    ${esc(f.categories.join(' · '))}
                </div>

                ${f.note ? `<small>${esc(f.note)}</small>` : ''}

            </div>

            ${
                action
                    ? `<button type="button"
                        data-action="${action}"
                        data-id="${esc(f.id)}"
                        ${disabled ? 'disabled' : ''}>
                        ${label}
                       </button>`
                    : ''
            }

        </div>
    `;
}

// ============================
// 空页面
// ============================

function empty(msg) {

    return `
        <div class="empty">

            <img class="mascot"
                 src="images/mascot.webp"
                 alt="金毛">

            <p>${msg}</p>

        </div>
    `;
}

// ============================
// 通用按钮
// ============================

function btn(action, label, cls = '', id = '') {

    return `
        <button type="button"
                class="${cls}"
                data-action="${action}"
                data-id="${esc(id)}">

            ${label}

        </button>
    `;
}

// ============================
// 页面渲染
// ============================

function render() {

    nav.innerHTML = tabs.map((t, i) => `
        <button type="button"
                class="${tab === i ? 'active' : ''}"
                data-action="tab"
                data-id="${i}">

            <span>${icons[i]}</span>

            ${t}

            ${
                i === 1 && ids(today()).length
                    ? ` (${ids(today()).length})`
                    : ''
            }

        </button>
    `).join('');

    let html = `<h1>${tabs[tab]}</h1>`;

    // ============================
    // 今天菜单
    // ============================

    if (tab === 0) {

        html += `
            <div class="chips">

                ${['全部', ...cats].map(c =>
                    btn(
                        'filter',
                        c,
                        filter === c ? 'active' : '',
                        c
                    )
                ).join('')}

            </div>
        `;

        html += data.foods
            .filter(f =>
                filter === '全部' ||
                f.categories.includes(filter)
            )
            .map(f =>
                row(
                    f,
                    'addToday',
                    ids(today()).includes(f.id) ? '✓' : '＋',
                    ids(today()).includes(f.id)
                )
            )
            .join('') || empty('还没有菜品，去添加吧！');
    }

    // ============================
    // 今天吃啥
    // ============================

    if (tab === 1) {

        html += `
            <div class="line">

                <span>已选 ${ids(today()).length} 道菜</span>

                ${btn('recommend', '帮我想想', 'primary')}

            </div>
        `;

        html += foods(today())
            .map(f => row(f, 'removeToday', '−'))
            .join('') || empty('今天还没选菜哦！');
    }

    // ============================
    // 恰饭记录
    // ============================

    if (tab === 2) {

        html += calendar();
    }

    // ============================
    // 添加菜品
    // ============================

    if (tab === 3) {

        html += `
            <div class="chips">

                ${btn(
                    'mode',
                    '添加',
                    mode === 'add' ? 'active' : '',
                    'add'
                )}

                ${btn(
                    'mode',
                    '修改',
                    mode === 'edit' ? 'active' : '',
                    'edit'
                )}

            </div>
        `;

        html += mode === 'add'
            ? form()
            : data.foods
                .map(f => row(f, 'edit', '修改'))
                .join('') || empty('还没有菜品');

        // 菜品和恰饭记录独立管理

        html += `
            <section class="card">

                <h2>菜品管理</h2>

                ${btn(
                    'exportFoods',
                    '导出菜品',
                    'primary wide'
                )}

                ${btn(
                    'importFoods',
                    '导入菜品（合并）',
                    'wide'
                )}

                <p class="muted">
                    包含菜品名称、照片、分类和备注。
                    同名菜品不会被覆盖，
                    不影响恰饭记录。
                </p>

            </section>

            <section class="card">

                <h2>恰饭记录管理</h2>

                ${btn(
                    'exportRecords',
                    '导出恰饭记录',
                    'primary wide'
                )}

                ${btn(
                    'importRecords',
                    '导入恰饭记录（覆盖）',
                    'wide'
                )}

                <p class="muted">
                    导入将覆盖所有恰饭记录，
                    不会修改或删除已有菜品。
                </p>

            </section>

            <p class="muted">
                数据仅保存在当前设备，
                建议定期导出备份。
            </p>
        `;
    }

    app.innerHTML = html;
}

// ============================
// 恰饭记录日历
// ============================

function calendar() {

    let y = month.getFullYear();
    let m = month.getMonth();

    let first = new Date(y, m, 1);
    let last = new Date(y, m + 1, 0);

    let lo = key(shift(new Date(), -30));
    let hi = key(shift(new Date(), 30));

    let h = `
        <div class="card">

            <div class="line">

                <button type="button"
                        data-action="month"
                        data-id="-1"
                        ${key(new Date(y, m, 0)) < lo ? 'disabled' : ''}>
                    ‹
                </button>

                <strong>${y}年 ${m + 1}月</strong>

                <button type="button"
                        data-action="month"
                        data-id="1"
                        ${key(new Date(y, m + 1, 1)) > hi ? 'disabled' : ''}>
                    ›
                </button>

            </div>

            <div class="calendar">

                ${['日', '一', '二', '三', '四', '五', '六']
                    .map(x => `<span class="muted">${x}</span>`)
                    .join('')}

                ${'<span></span>'.repeat(first.getDay())}
    `;

    for (let i = 1; i <= last.getDate(); i++) {

        let k = key(new Date(y, m, i));

        h += `
            <button type="button"
                    data-action="day"
                    data-id="${k}"
                    class="${k === key(selected) ? 'active' : ''}"
                    ${k < lo || k > hi ? 'disabled' : ''}>

                ${i}

                <span class="dot">
                    ${ids(k).length ? '●' : ''}
                </span>

            </button>
        `;
    }

    return h + `
            </div>

        </div>

        <div class="line">

            <h2>${key(selected)}</h2>

            ${btn('picker', '＋ 添加菜品', 'primary')}

        </div>
    ` + (
        foods(key(selected))
            .map(f => row(f, 'removeDay', '−'))
            .join('') ||
        '<p class="muted">当天没有记录</p>'
    );
}

// ============================
// 添加和修改菜品表单
// ============================

function form(f) {

    return `
        <form id="foodForm">

            <label>
                菜品名称

                <input name="name"
                       type="text"
                       required
                       maxlength="100"
                       value="${esc(f?.name)}">
            </label>

            <label>分类（可多选）</label>

            <div class="chips">

                ${cats.map(c => `
                    <label class="check">

                        <input type="checkbox"
                               name="category"
                               value="${c}"
                               ${f?.categories.includes(c) ? 'checked' : ''}>

                        ${c}

                    </label>
                `).join('')}

            </div>

            <label>
                照片

                <input type="file"
                       accept="image/*"
                       id="photoInput">
            </label>

            <img id="photoPreview"
                 class="preview"
                 ${
                     safePhoto(f?.imageData)
                         ? `src="${safePhoto(f.imageData)}"`
                         : 'hidden'
                 }>

            ${btn('clearPhoto', '移除照片')}

            <label>
                备注

                <textarea name="note">${esc(f?.note)}</textarea>
            </label>

            <button type="submit"
                    class="primary wide">
                保存菜品
            </button>

            ${
                f
                    ? btn(
                        'delete',
                        '删除菜品',
                        'danger wide',
                        f.id
                    )
                    : ''
            }

        </form>
    `;
}

// ============================
// 打开弹窗
// ============================

function openModal(h) {

    modal.innerHTML = h;

    if (!modal.open) {

        modal.showModal();
    }
}

// ============================
// 加权随机推荐
// ============================

function recommend() {

    if (seenDay !== today()) {

        seen.clear();

        seenDay = today();
    }

    let current = foods(today());

    let near = new Set();

    // 查找前后5天出现过的菜品

    for (let n = -5; n <= 5; n++) {

        if (n) {

            ids(key(shift(new Date(), n)))
                .forEach(x => near.add(x));
        }
    }

    let candidates = data.foods
        .filter(f =>
            !ids(today()).includes(f.id) &&
            !seen.has(f.id)
        )
        .map(f => {

            let w = 1;

            // 只有其他分类，权重0.8

            if (
                f.categories.length === 1 &&
                f.categories[0] === '其他'
            ) {

                w = Math.min(w, 0.8);
            }

            // 与今天已选菜品分类重复，权重0.4

            if (
                current.some(g =>
                    g.categories.some(c =>
                        f.categories.includes(c)
                    )
                )
            ) {

                w = Math.min(w, 0.4);
            }

            // 前后5天出现过，权重0.2

            if (near.has(f.id)) {

                w = Math.min(w, 0.2);
            }

            return { f, w };
        });

    // 没有更多推荐

    if (!candidates.length) {

        openModal(`
            <h2>没有更多推荐啦</h2>

            <p>
                ${
                    data.foods.length === 0
                        ? '请先添加菜品。'
                        : data.foods.every(f =>
                            ids(today()).includes(f.id)
                        )
                            ? '所有菜品都已加入今天菜单。'
                            : '所有可选菜品都推荐过了。'
                }
            </p>

            ${
                data.foods.some(f =>
                    !ids(today()).includes(f.id)
                )
                    ? btn(
                        'resetRecommend',
                        '重新推荐',
                        'primary'
                    )
                    : ''
            }

            ${btn('close', '取消')}
        `);

        return;
    }

    let r = Math.random() *
        candidates.reduce((s, x) => s + x.w, 0);

    let f = candidates.at(-1).f;

    for (const x of candidates) {

        r -= x.w;

        if (r < 0) {

            f = x.f;

            break;
        }
    }

    seen.add(f.id);

    openModal(`
        <div class="empty">

            <img class="mascot"
                 src="images/mascot.webp"
                 alt="">

        </div>

        <h2>今天要不要吃这个？</h2>

        ${row(f)}

        ${btn(
            'acceptRecommend',
            '添加到今天',
            'primary wide',
            f.id
        )}

        <div class="line">

            ${btn('close', '取消')}

            ${btn('recommend', '换一个')}

        </div>
    `);
}

// ============================
// 修改指定日期菜单
// ============================

async function changeMenu(k, id, add) {

    let next = structuredClone(data);

    let s = new Set(ids(k));

    add ? s.add(id) : s.delete(id);

    next.mealRecords[k] = [...s];

    return commit(next);
}

// ============================
// 通用备份下载函数
// ============================

function downloadBackup(backup, filename) {

    const blob = new Blob(
        [JSON.stringify(backup)],
        { type: 'application/json' }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;

    link.download = filename;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {

        URL.revokeObjectURL(url);

    }, 30000);
}

// ============================
// 导出菜品
// ============================

function exportFoods() {

    const backup = {

        type: 'foods',

        version: 1,

        foods: data.foods
    };

    downloadBackup(
        backup,
        `RyanEat_Foods_${today()}.json`
    );
}

// ============================
// 导出恰饭记录
// ============================

function exportRecords() {

    const records = {};

    for (const [date, foodIDs] of Object.entries(
        data.mealRecords
    )) {

        const names = [];

        for (const id of foodIDs) {

            const food = data.foods.find(
                f => f.id === id
            );

            if (!food) {

                alert(
                    '导出失败：存在无法匹配的菜品记录。'
                );

                return;
            }

            names.push(food.name);
        }

        records[date] = names;
    }

    const backup = {

        type: 'records',

        version: 1,

        mealRecords: records
    };

    downloadBackup(
        backup,
        `RyanEat_Records_${today()}.json`
    );
}

// ============================
// 导入菜品（合并）
// ============================

async function importFoods(x) {

    if (
        !x ||
        (x.type && x.type !== 'foods') ||
        !Array.isArray(x.foods)
    ) {

        throw new Error(
            '请选择正确的菜品备份文件'
        );
    }

    // 检查菜品格式

    for (const food of x.foods) {

        if (
            !food ||
            typeof food.id !== 'string' ||
            !/^[\w-]+$/.test(food.id) ||
            typeof food.name !== 'string' ||
            !food.name.trim() ||
            !Array.isArray(food.categories) ||
            !food.categories.length ||
            !food.categories.every(c => cats.includes(c)) ||
            typeof food.note !== 'string' ||
            (food.imageData && !safePhoto(food.imageData))
        ) {

            throw new Error(
                '菜品数据格式不正确'
            );
        }
    }

    if (!confirm(
        '将添加新的菜品，同名菜品不会被覆盖，恰饭记录不会改变。确定继续？'
    )) {

        return;
    }

    const next = structuredClone(data);

    const usedIDs = new Set(
        next.foods.map(f => f.id)
    );

    let added = 0;

    let skipped = 0;

    for (const imported of x.foods) {

        // 使用统一名称比较规则
        // 忽略首尾空格和英文大小写

        const existing = next.foods.find(
            f => normalizeName(f.name) ===
                 normalizeName(imported.name)
        );

        // 同名菜品直接跳过

        if (existing) {

            skipped++;

            continue;
        }

        // 添加新菜品及照片

        const food = structuredClone(imported);

        food.name = food.name.trim();

        // 防止ID重复

        while (usedIDs.has(food.id)) {

            food.id = crypto.randomUUID();
        }

        usedIDs.add(food.id);

        next.foods.push(food);

        added++;
    }

    // 不修改恰饭记录

    if (await commit(next)) {

        seen.clear();

        photo = null;

        alert(
            '菜品导入成功！\n\n' +
            `新增菜品：${added} 道\n` +
            `跳过同名菜品：${skipped} 道\n\n` +
            '恰饭记录未改变'
        );
    }
}

// ============================
// 导入恰饭记录（覆盖）
// ============================

async function importRecords(x) {

    if (
        !x ||
        (x.type && x.type !== 'records') ||
        !x.mealRecords ||
        typeof x.mealRecords !== 'object' ||
        Array.isArray(x.mealRecords)
    ) {

        throw new Error(
            '请选择正确的恰饭记录备份文件'
        );
    }

    const records = {};

    const missing = new Set();

    const ambiguous = new Set();

    // 兼容旧版完整备份

    const isOldBackup =
        !x.type && Array.isArray(x.foods);

    const oldFoodMap = new Map();

    if (isOldBackup) {

        for (const food of x.foods) {

            if (
                !food ||
                typeof food.id !== 'string' ||
                typeof food.name !== 'string' ||
                oldFoodMap.has(food.id)
            ) {

                throw new Error(
                    '旧版备份中的菜品格式不正确'
                );
            }

            oldFoodMap.set(
                food.id,
                food.name
            );
        }
    }

    // 读取全部恰饭记录

    for (const [date, values] of Object.entries(
        x.mealRecords
    )) {

        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            !Array.isArray(values) ||
            !values.every(v => typeof v === 'string')
        ) {

            throw new Error(
                '恰饭记录格式不正确'
            );
        }

        const parsedDate = new Date(
            date + 'T12:00:00'
        );

        if (
            Number.isNaN(parsedDate.getTime()) ||
            key(parsedDate) !== date
        ) {

            throw new Error(
                '备份中存在无效日期'
            );
        }

        const foodIDs = [];

        for (const value of values) {

            // 新版备份保存菜品名称
            // 旧版备份保存菜品ID

            const name = isOldBackup
                ? oldFoodMap.get(value)
                : value;

            if (
                typeof name !== 'string' ||
                !name.trim()
            ) {

                throw new Error(
                    '备份中存在无效菜品记录'
                );
            }

            // 使用统一名称比较规则

            const matches = data.foods.filter(
                f => normalizeName(f.name) ===
                     normalizeName(name)
            );

            if (matches.length === 1) {

                foodIDs.push(matches[0].id);

            } else if (matches.length > 1) {

                ambiguous.add(name);

            } else {

                missing.add(name);
            }
        }

        records[date] = [
            ...new Set(foodIDs)
        ];
    }

    // 缺少菜品或存在重复名称时停止导入

    if (missing.size || ambiguous.size) {

        let message = '导入失败。\n\n';

        if (missing.size) {

            message +=
                '手机中缺少以下菜品：\n' +
                [...missing].join('\n') +
                '\n\n请先导入菜品。\n\n';
        }

        if (ambiguous.size) {

            message +=
                '以下菜品存在多个同名项目：\n' +
                [...ambiguous].join('\n') +
                '\n\n请先修改重复的菜品名称。\n\n';
        }

        message += '原有恰饭记录未改变。';

        alert(message);

        return;
    }

    if (!confirm(
        '导入将覆盖所有已有恰饭记录，包括今天的菜单。已有菜品不会改变。确定继续？'
    )) {

        return;
    }

    const next = structuredClone(data);

    // 只覆盖恰饭记录

    next.mealRecords = records;

    if (await commit(next)) {

        seen.clear();

        alert(
            '恰饭记录导入成功！\n\n' +
            `共导入 ${Object.keys(records).length} 天的记录\n\n` +
            '原有菜品未改变'
        );
    }
}

// ============================
// 按钮点击事件
// ============================

document.addEventListener('click', async e => {

    let b = e.target.closest('button[data-action]');

    if (!b) return;

    e.preventDefault();

    if (busy) return;

    let a = b.dataset.action;

    let id = b.dataset.id;

    if (a === 'tab') {

        tab = Number(id);

        photo = null;

        editing = null;

        render();

    } else if (a === 'filter') {

        filter = id;

        render();

    } else if (a === 'mode') {

        mode = id;

        photo = null;

        editing = null;

        render();

    } else if (
        a === 'addToday' ||
        a === 'removeToday' ||
        a === 'removeDay'
    ) {

        await changeMenu(
            a === 'removeDay' ? key(selected) : today(),
            id,
            a === 'addToday'
        );

    } else if (a === 'month') {

        month = new Date(
            month.getFullYear(),
            month.getMonth() + Number(id),
            1
        );

        render();

    } else if (a === 'day') {

        selected = new Date(id + 'T12:00:00');

        render();

    } else if (a === 'picker') {

        chosen = new Set(ids(key(selected)));

        openModal(`
            <h2>选择菜品</h2>

            ${data.foods.map(f => `
                <label class="check">

                    <input type="checkbox"
                           data-pick="${esc(f.id)}"
                           ${chosen.has(f.id) ? 'checked' : ''}>

                    ${esc(f.name)}

                </label>
            `).join('')}

            ${btn(
                'savePicker',
                '保存',
                'primary wide'
            )}

            ${btn('close', '取消', 'wide')}
        `);

    } else if (a === 'savePicker') {

        let next = structuredClone(data);

        next.mealRecords[key(selected)] = [
            ...modal.querySelectorAll('[data-pick]:checked')
        ].map(x => x.dataset.pick);

        if (await commit(next)) {

            modal.close();
        }

    } else if (a === 'recommend') {

        recommend();

    } else if (a === 'resetRecommend') {

        seen.clear();

        recommend();

    } else if (a === 'acceptRecommend') {

        if (await changeMenu(today(), id, true)) {

            modal.close();
        }

    } else if (a === 'close') {

        modal.close();

        editing = null;

        photo = null;

    } else if (a === 'edit') {

        editing = data.foods.find(
            f => f.id === id
        );

        if (!editing) return;

        photo = editing.imageData;

        openModal(`
            <h2>修改菜品</h2>

            ${form(editing)}

            ${btn('close', '取消', 'wide')}
        `);

    } else if (a === 'clearPhoto') {

        photo = null;

        let f = b.closest('form');

        f.querySelector('#photoPreview').hidden = true;

        f.querySelector('#photoInput').value = '';

    } else if (a === 'delete') {

        if (confirm(
            '确定删除这道菜及其所有菜单记录？'
        )) {

            let next = structuredClone(data);

            next.foods = next.foods.filter(
                f => f.id !== id
            );

            for (let k in next.mealRecords) {

                next.mealRecords[k] =
                    next.mealRecords[k].filter(
                        x => x !== id
                    );
            }

            if (await commit(next)) {

                modal.close();

                editing = null;

                photo = null;
            }
        }

    } else if (a === 'exportFoods') {

        exportFoods();

    } else if (a === 'exportRecords') {

        exportRecords();

    } else if (a === 'importFoods') {

        importType = 'foods';

        document.querySelector('#importFile').click();

    } else if (a === 'importRecords') {

        importType = 'records';

        document.querySelector('#importFile').click();
    }
});

// ============================
// 保存菜品
// ============================


document.addEventListener('submit', async e => {

    if (e.target.id !== 'foodForm') return;

    e.preventDefault();

    if (busy) return;

    let fd = new FormData(e.target);

    let categories = fd.getAll('category');

    let name = fd.get('name').trim();

    // 检查名称和分类

    if (!name || !categories.length) {

        alert('请填写名称并选择分类');

        return;
    }

    // 检查菜品名称是否重复

    const duplicate = data.foods.some(f =>

        normalizeName(f.name) === normalizeName(name) &&

        f.id !== editing?.id
    );

    if (duplicate) {

        alert(
            `菜品「${name}」已经存在，请使用其他名称。`
        );

        const nameInput = e.target.querySelector(
            'input[name="name"]'
        );

        nameInput.focus();

        nameInput.select();

        return;
    }

    // 检查照片是否处理完成

    if (e.target.dataset.loading === 'yes') {

        alert('照片正在处理，请稍候');

        return;
    }

    // 记录当前是添加还是修改

    const isEditing = editing !== null;

    let f = {

        id: editing?.id || crypto.randomUUID(),

        name,

        categories,

        note: fd.get('note'),

        imageData: photo
    };

    let next = structuredClone(data);

    if (isEditing) {

        next.foods = next.foods.map(
            x => x.id === f.id ? f : x
        );

    } else {

        next.foods.push(f);
    }

    // 保存菜品

    if (await commit(next)) {

        editing = null;

        photo = null;

        // 修改菜品成功

        if (isEditing) {

            mode = 'edit';

            render();

            openModal(`

                <div style="
                    position: relative;
                    overflow: hidden;
                    border-radius: 20px;
                    padding: 24px 16px;
                    text-align: center;
                    background: #fff8ed;
                ">

                    <div style="
                        position: absolute;
                        inset: 0;
                        background-image: url('images/background.webp');
                        background-size: cover;
                        background-position: center;
                        opacity: 0.25;
                        pointer-events: none;
                    "></div>

                    <div style="
                        position: relative;
                        z-index: 1;
                    ">

                        <img
                            src="images/mascot.webp"
                            alt="小狗"
                            style="
                                display: block;
                                width: 160px;
                                max-width: 80%;
                                margin: 0 auto 16px;
                            "
                        >

                        <h2 style="
                            color: #805024;
                            margin: 12px 0 24px;
                            text-align: center;
                        ">
                            修改已保存
                        </h2>

                        ${btn(
                            'close',
                            '返回菜品列表',
                            'primary wide'
                        )}

                    </div>

                </div>

            `);

        } else {

            // 添加菜品成功
            // 自动清空表单，不弹出提示

            mode = 'add';

            if (modal.open) {

                modal.close();
            }

            render();
        }
    }
});

// ============================
// 照片上传及备份导入
// ============================

document.addEventListener('change', async e => {

    // 上传照片

    if (e.target.id === 'photoInput') {

        let f = e.target.files[0];

        if (!f) return;

        let form = e.target.closest('form');

        form.dataset.loading = 'yes';

        try {

            let bitmap = await createImageBitmap(f);

            let scale = Math.min(
                1,
                1000 / Math.max(
                    bitmap.width,
                    bitmap.height
                )
            );

            let c = document.createElement('canvas');

            c.width = Math.max(
                1,
                Math.round(bitmap.width * scale)
            );

            c.height = Math.max(
                1,
                Math.round(bitmap.height * scale)
            );

            let ctx = c.getContext('2d');

            ctx.fillStyle = 'white';

            ctx.fillRect(
                0,
                0,
                c.width,
                c.height
            );

            ctx.drawImage(
                bitmap,
                0,
                0,
                c.width,
                c.height
            );

            bitmap.close();

            photo = c.toDataURL(
                'image/jpeg',
                0.82
            );

            let p = form.querySelector(
                '#photoPreview'
            );

            p.src = photo;

            p.hidden = false;

        } catch {

            alert(
                '无法读取照片，请选择 JPG 或 PNG'
            );

        } finally {

            form.dataset.loading = 'no';
        }
    }

    // 导入备份

    if (e.target.id === 'importFile') {

        const currentImportType = importType;

        try {

            const file = e.target.files[0];

            if (!file) return;

            const x = JSON.parse(
                await file.text()
            );

            if (currentImportType === 'foods') {

                await importFoods(x);

            } else if (
                currentImportType === 'records'
            ) {

                await importRecords(x);
            }

        } catch (error) {

            alert(
                '导入失败：' +
                (
                    error.message ||
                    '备份文件格式不正确'
                )
            );

        } finally {

            e.target.value = '';
        }
    }
});

// ============================
// 关闭弹窗
// ============================

modal.addEventListener('close', () => {

    editing = null;

    photo = null;
});

// ============================
// 跨天自动刷新
// ============================

let lastDay = today();

function refreshDay() {

    if (today() !== lastDay) {

        lastDay = today();

        selected = new Date();

        month = new Date();

        seen.clear();

        render();
    }
}

document.addEventListener(
    'visibilitychange',
    refreshDay
);

setInterval(
    refreshDay,
    30000
);

// ============================
// 加载本地数据库
// ============================

loadData()
    .then(x => {

        data = x;

        render();
    })
    .catch(() => {

        app.textContent =
            '无法打开本地数据库，请检查浏览器设置。';
    });

// ============================
// 注册 Service Worker
// ============================

if ('serviceWorker' in navigator) {

    navigator.serviceWorker
        .register('./sw.js')
        .catch(console.warn);
}
