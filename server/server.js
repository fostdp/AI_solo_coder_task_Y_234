const express = require('express');
const cors = require('cors');
const path = require('path');
const { runQuery, getQuery, allQuery } = require('./database');

const app = express();
const PORT = 8080;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/materials', async (req, res) => {
    try {
        const materials = await allQuery('SELECT * FROM materials ORDER BY dynasty, name');
        res.json(materials);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/materials/:id', async (req, res) => {
    try {
        const material = await getQuery('SELECT * FROM materials WHERE id = ?', [req.params.id]);
        if (!material) return res.status(404).json({ error: '原料未找到' });
        res.json(material);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/craft-techniques', async (req, res) => {
    try {
        const techniques = await allQuery('SELECT * FROM craft_techniques ORDER BY difficulty, dynasty');
        res.json(techniques);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/craft-techniques/:id', async (req, res) => {
    try {
        const technique = await getQuery('SELECT * FROM craft_techniques WHERE id = ?', [req.params.id]);
        if (!technique) return res.status(404).json({ error: '工艺未找到' });
        res.json(technique);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/craft-comparison', async (req, res) => {
    try {
        const { technique_ids } = req.query;
        let techniques;
        
        if (technique_ids) {
            const ids = technique_ids.split(',').map(Number).filter(n => !isNaN(n));
            const placeholders = ids.map(() => '?').join(',');
            techniques = await allQuery(
                `SELECT * FROM craft_techniques WHERE id IN (${placeholders})`,
                ids
            );
        } else {
            techniques = await allQuery('SELECT * FROM craft_techniques ORDER BY expected_concentration DESC');
        }
        
        const comparison = {
            techniques: techniques,
            metrics: {
                concentration: {
                    label: '预期酒精度',
                    unit: '%',
                    data: techniques.map(t => ({
                        name: t.name,
                        value: t.expected_concentration
                    }))
                },
                yield: {
                    label: '预期产量',
                    unit: 'ml',
                    data: techniques.map(t => ({
                        name: t.name,
                        value: t.expected_yield
                    }))
                },
                difficulty: {
                    label: '工艺难度',
                    unit: '级',
                    data: techniques.map(t => ({
                        name: t.name,
                        value: t.difficulty
                    }))
                },
                efficiency: {
                    label: '出酒效率',
                    unit: '%',
                    data: techniques.map(t => ({
                        name: t.name,
                        value: t.expected_yield > 0 ? 
                            Math.round((t.expected_concentration * t.expected_yield / 5000) * 100) : 0
                    }))
                }
            },
            ranking: {
                byConcentration: [...techniques].sort((a, b) => b.expected_concentration - a.expected_concentration),
                byYield: [...techniques].sort((a, b) => b.expected_yield - a.expected_yield),
                byDifficulty: [...techniques].sort((a, b) => a.difficulty - b.difficulty)
            }
        };
        
        res.json(comparison);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/records', async (req, res) => {
    try {
        const { material_id, material_name, heat_level, technique_id, technique_name, curve_data } = req.body;
        const result = await runQuery(`
            INSERT INTO distillation_records (material_id, material_name, heat_level, technique_id, technique_name, curve_data)
            VALUES (?, ?, ?, ?, ?, ?)
        `, [material_id, material_name, heat_level, technique_id, technique_name, curve_data || '[]']);
        res.json({ id: result.lastID });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/records/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { total_yield, average_concentration, status, curve_data } = req.body;
        
        const updates = [];
        const params = [];
        
        if (total_yield !== undefined) {
            updates.push('total_yield = ?');
            params.push(total_yield);
        }
        if (average_concentration !== undefined) {
            updates.push('average_concentration = ?');
            params.push(average_concentration);
        }
        if (status !== undefined) {
            updates.push('status = ?');
            params.push(status);
        }
        if (curve_data !== undefined) {
            updates.push('curve_data = ?');
            params.push(typeof curve_data === 'string' ? curve_data : JSON.stringify(curve_data));
        }
        
        if (status === 'completed') {
            updates.push('end_time = CURRENT_TIMESTAMP');
        }
        
        params.push(id);
        
        await runQuery(`
            UPDATE distillation_records 
            SET ${updates.join(', ')}
            WHERE id = ?
        `, params);
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/snapshots', async (req, res) => {
    try {
        const { 
            record_id, temperature, alcohol_concentration, 
            current_yield, steam_flow, fractionation_efficiency,
            condensation_efficiency, heat_level
        } = req.body;
        const result = await runQuery(`
            INSERT INTO distillation_snapshots 
            (record_id, temperature, alcohol_concentration, current_yield, steam_flow, 
             fractionation_efficiency, condensation_efficiency, heat_level)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [record_id, temperature, alcohol_concentration, current_yield, steam_flow,
            fractionation_efficiency || 0, condensation_efficiency || 0, heat_level || 0]);
        res.json({ id: result.lastID });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/records', async (req, res) => {
    try {
        const records = await allQuery(`
            SELECT * FROM distillation_records 
            ORDER BY start_time DESC 
            LIMIT 20
        `);
        res.json(records);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/records/:id/snapshots', async (req, res) => {
    try {
        const { id } = req.params;
        const snapshots = await allQuery(`
            SELECT * FROM distillation_snapshots 
            WHERE record_id = ? 
            ORDER BY timestamp ASC
        `, [id]);
        res.json(snapshots);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/records/:id/curve', async (req, res) => {
    try {
        const { id } = req.params;
        const record = await getQuery('SELECT curve_data FROM distillation_records WHERE id = ?', [id]);
        if (!record) return res.status(404).json({ error: '记录未找到' });
        
        let curveData = [];
        try {
            curveData = JSON.parse(record.curve_data || '[]');
        } catch (e) {
            curveData = [];
        }
        
        if (curveData.length === 0) {
            const snapshots = await allQuery(`
                SELECT temperature, alcohol_concentration, current_yield, 
                       steam_flow, fractionation_efficiency, condensation_efficiency, heat_level
                FROM distillation_snapshots 
                WHERE record_id = ? 
                ORDER BY timestamp ASC
            `, [id]);
            
            curveData = snapshots.map((s, i) => ({
                time: i,
                temperature: s.temperature,
                alcoholConcentration: s.alcohol_concentration,
                currentYield: s.current_yield,
                steamFlow: s.steam_flow,
                fractionationEfficiency: s.fractionation_efficiency,
                condensationEfficiency: s.condensation_efficiency,
                heatLevel: s.heat_level
            }));
        }
        
        res.json({ recordId: id, curveData });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/records/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const record = await getQuery('SELECT * FROM distillation_records WHERE id = ?', [id]);
        if (!record) return res.status(404).json({ error: '记录未找到' });
        res.json(record);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/records-compare', async (req, res) => {
    try {
        const { record_ids } = req.query;
        if (!record_ids) return res.status(400).json({ error: '请提供record_ids参数' });
        
        const ids = record_ids.split(',').map(Number).filter(n => !isNaN(n));
        if (ids.length < 2) return res.status(400).json({ error: '至少需要2条记录进行比较' });
        
        const placeholders = ids.map(() => '?').join(',');
        const records = await allQuery(
            `SELECT * FROM distillation_records WHERE id IN (${placeholders}) AND status = 'completed'`,
            ids
        );
        
        const comparisons = [];
        for (const record of records) {
            let curveData = [];
            try {
                curveData = JSON.parse(record.curve_data || '[]');
            } catch (e) {
                curveData = [];
            }
            
            comparisons.push({
                record: record,
                curveData: curveData,
                stats: {
                    totalYield: record.total_yield,
                    avgConcentration: record.average_concentration,
                    duration: record.end_time && record.start_time ? 
                        (new Date(record.end_time) - new Date(record.start_time)) / 1000 : 0,
                    efficiency: record.total_yield > 0 ? 
                        (record.average_concentration * record.total_yield / 5000 * 100).toFixed(1) : 0
                }
            });
        }
        
        res.json({ comparisons });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

process.on('uncaughtException', (err) => {
    console.error('服务器未捕获的异常:', err);
    console.error(err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('服务器未处理的Promise拒绝:', reason);
});

setTimeout(() => {
    app.listen(PORT, () => {
        console.log(`✅ 古代酿酒蒸馏模拟器运行在 http://localhost:${PORT}`);
        console.log(`✅ 请在浏览器中访问 http://localhost:${PORT}`);
    });
}, 1000);
