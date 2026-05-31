const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '..', 'data', 'distillation.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS materials (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            sugar_content REAL NOT NULL,
            initial_alcohol REAL NOT NULL,
            description TEXT,
            dynasty TEXT DEFAULT '古代',
            region TEXT DEFAULT '中原',
            flavor_type TEXT DEFAULT '浓香',
            typical_liquor TEXT DEFAULT ''
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS distillation_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            material_id INTEGER,
            material_name TEXT NOT NULL,
            heat_level REAL NOT NULL,
            technique_id INTEGER,
            technique_name TEXT,
            start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
            end_time DATETIME,
            total_yield REAL DEFAULT 0,
            average_concentration REAL DEFAULT 0,
            status TEXT DEFAULT 'running',
            curve_data TEXT DEFAULT '[]',
            FOREIGN KEY (material_id) REFERENCES materials(id),
            FOREIGN KEY (technique_id) REFERENCES craft_techniques(id)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS distillation_snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_id INTEGER NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            temperature REAL NOT NULL,
            alcohol_concentration REAL NOT NULL,
            current_yield REAL NOT NULL,
            steam_flow REAL NOT NULL,
            fractionation_efficiency REAL DEFAULT 0,
            condensation_efficiency REAL DEFAULT 0,
            heat_level REAL DEFAULT 0,
            FOREIGN KEY (record_id) REFERENCES distillation_records(id)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS craft_techniques (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            dynasty TEXT NOT NULL,
            description TEXT,
            heat_strategy TEXT NOT NULL,
            optimal_material TEXT DEFAULT '',
            expected_concentration REAL DEFAULT 0,
            expected_yield REAL DEFAULT 0,
            difficulty INTEGER DEFAULT 1
        )
    `);

    db.get('SELECT COUNT(*) as count FROM materials', (err, row) => {
        if (err) {
            console.error('检查原料表失败:', err);
            return;
        }

        if (row.count === 0) {
            const materials = [
                ['高粱酒醅', 0.15, 0.08, '传统高粱发酵酒醅，香气浓郁', '唐宋', '北方', '浓香', '泸州老窖风格'],
                ['玉米醪液', 0.12, 0.06, '玉米发酵醪液，口感醇厚', '明清', '东北', '清香', '北大仓风格'],
                ['糯米酒', 0.18, 0.10, '糯米发酵甜酒，绵柔香甜', '汉唐', '江南', '米香', '桂林三花风格'],
                ['大麦麦芽', 0.10, 0.05, '大麦麦芽汁，清爽甘冽', '宋元', '西北', '清香', '青海互助风格'],
                ['杂粮混醅', 0.14, 0.07, '多种谷物混合发酵，风味独特', '明清', '四川', '兼香', '五粮液风格'],
                ['红薯酒醅', 0.11, 0.04, '红薯发酵酒醅，质朴浓烈', '近代', '华北', '薯香', '民间土酿风格'],
                ['黍米黄酒', 0.16, 0.09, '黍米酿制黄酒，醇厚甘甜', '先秦', '中原', '黄酒', '绍兴花雕风格'],
                ['青稞酒醅', 0.13, 0.06, '高原青稞发酵，清冽纯净', '吐蕃', '西藏', '清馨', '西藏青稞酒风格']
            ];

            const stmt = db.prepare(`
                INSERT INTO materials (name, sugar_content, initial_alcohol, description, dynasty, region, flavor_type, typical_liquor)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `);

            db.serialize(() => {
                materials.forEach(mat => {
                    stmt.run(...mat);
                });
                stmt.finalize((err) => {
                    if (err) console.error('初始化原料失败:', err);
                    else console.log('✓ 已初始化原料数据（含古代酒类）');
                });
            });
        } else {
            console.log(`✓ 原料数据已存在 (${row.count}条)`);
        }
    });

    db.get('SELECT COUNT(*) as count FROM craft_techniques', (err, row) => {
        if (err) {
            console.error('检查工艺表失败:', err);
            return;
        }

        if (row.count === 0) {
            const techniques = [
                ['文火慢蒸法', '唐代', '以文火持续加热，缓慢蒸馏，追求极致纯净', 'low_steady', '糯米酒', 75.0, 350, 3],
                ['中火均衡法', '宋代', '中火控制温度均衡，产量与质量兼顾', 'medium_balanced', '高粱酒醅', 60.0, 420, 2],
                ['武火急蒸法', '明代', '大火急蒸快速出酒，适合急需但浓度较低', 'high_rapid', '杂粮混醅', 40.0, 480, 1],
                ['三段取酒法', '清代', '分酒头、酒身、酒尾三段，分别控制火力', 'three_stage', '高粱酒醅', 65.0, 380, 5],
                ['回沙复蒸法', '清代', '将初蒸酒液回锅复蒸，大幅提升纯度', 'double_distill', '高粱酒醅', 85.0, 200, 4],
                ['加浆勾调法', '民国', '蒸馏后按比例加浆水勾调，灵活控制度数', 'blend_adjust', '杂粮混醅', 55.0, 450, 2]
            ];

            const stmt = db.prepare(`
                INSERT INTO craft_techniques (name, dynasty, description, heat_strategy, optimal_material, expected_concentration, expected_yield, difficulty)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `);

            db.serialize(() => {
                techniques.forEach(t => {
                    stmt.run(...t);
                });
                stmt.finalize((err) => {
                    if (err) console.error('初始化工艺失败:', err);
                    else console.log('✓ 已初始化古代工艺数据');
                });
            });
        } else {
            console.log(`✓ 工艺数据已存在 (${row.count}条)`);
        }
    });
});

process.on('uncaughtException', (err) => {
    console.error('未捕获的异常:', err);
    console.error(err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('未处理的Promise拒绝:', reason);
});

function runQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) reject(err);
            else resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function allQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

module.exports = {
    db,
    runQuery,
    getQuery,
    allQuery
};
