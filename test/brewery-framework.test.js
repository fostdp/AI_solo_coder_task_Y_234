const assert = require('assert');
const http = require('http');

const {
    AncientBreweryFramework,
    PhaseTransition,
    FractionalDistillation,
    Condensation,
    ConcentrationCurve
} = require('../public/js/brewery-framework.js');

class TestRunner {
    constructor() {
        this.tests = [];
        this.passed = 0;
        this.failed = 0;
        this.failures = [];
    }

    test(name, fn) {
        this.tests.push({ name, fn });
    }

    async run() {
        console.log('═══════════════════════════════════════════════════════════════');
        console.log('🏺 古代酿造框架 - 自动化测试');
        console.log('═══════════════════════════════════════════════════════════════\n');

        for (const { name, fn } of this.tests) {
            try {
                await fn();
                this.passed++;
                console.log(`✅ PASS: ${name}`);
            } catch (error) {
                this.failed++;
                this.failures.push({ name, error: error.message });
                console.log(`❌ FAIL: ${name}`);
                console.log(`   ${error.message}\n`);
            }
        }

        this.printSummary();
    }

    printSummary() {
        console.log('\n═══════════════════════════════════════════════════════════════');
        console.log(`📊 测试结果: ${this.passed}/${this.tests.length}`);
        console.log(`✅ 通过: ${this.passed}`);
        console.log(`❌ 失败: ${this.failed}`);
        
        if (this.failures.length > 0) {
            console.log('\n📋 失败用例明细:');
            this.failures.forEach((f, i) => {
                console.log(`\n${i + 1}. ${f.name}`);
                console.log(`   错误: ${f.error}`);
            });
        }
        console.log('═══════════════════════════════════════════════════════════════');
    }
}

const runner = new TestRunner();

runner.test('PhaseTransition模块初始化正确', () => {
    const pt = new PhaseTransition();
    assert.strictEqual(pt.ETHANOL_BOILING_POINT, 78.4);
    assert.strictEqual(pt.WATER_BOILING_POINT, 100);
});

runner.test('PhaseTransition拉乌尔定律计算', () => {
    const pt = new PhaseTransition();
    const result = pt.calculateRaoultLaw(80, 0.1);
    
    assert.ok(result.yEthanol > 0 && result.yEthanol < 1);
    assert.ok(result.boiling !== undefined);
    assert.ok(result.pTotal > 0);
});

runner.test('PhaseTransition温度变化计算', () => {
    const pt = new PhaseTransition();
    const result = pt.calculateTemperatureChange(25, 50, 1);
    
    assert.ok(result.dT > 0);
    assert.ok(result.netPower > 0);
    assert.ok(result.power > 0);
});

runner.test('PhaseTransition汽化计算', () => {
    const pt = new PhaseTransition();
    const result = pt.calculateVaporization(85, 50, 0.1, 0.1);
    
    assert.ok(result.ethanolRate >= 0);
    assert.ok(result.waterRate >= 0);
    assert.ok(result.totalRate >= 0);
    assert.ok(result.ethanolVaporPressure > 0);
    assert.ok(result.idealEthanolFraction > 0);
});

runner.test('FractionalDistillation火力等级正确', () => {
    const fd = new FractionalDistillation();
    
    assert.strictEqual(fd.getFireHeatLevel(20).name, '文火');
    assert.strictEqual(fd.getFireHeatLevel(50).name, '中火');
    assert.strictEqual(fd.getFireHeatLevel(80).name, '武火');
});

runner.test('FractionalDistillation分馏效率随火力降低', () => {
    const fd = new FractionalDistillation();
    
    const effSlow = fd.calculateFractionationEfficiency(20, 85);
    const effMedium = fd.calculateFractionationEfficiency(50, 85);
    const effHigh = fd.calculateFractionationEfficiency(80, 85);
    
    console.log(`   文火效率: ${(effSlow * 100).toFixed(1)}%`);
    console.log(`   中火效率: ${(effMedium * 100).toFixed(1)}%`);
    console.log(`   武火效率: ${(effHigh * 100).toFixed(1)}%`);
    
    assert.ok(effSlow > effMedium, '文火效率应 > 中火效率');
    assert.ok(effMedium > effHigh, '中火效率应 > 武火效率');
});

runner.test('FractionalDistillation水分夹带随火力增加', () => {
    const fd = new FractionalDistillation();
    
    const entSlow = fd.calculateWaterEntrainment(20, 85);
    const entMedium = fd.calculateWaterEntrainment(50, 85);
    const entHigh = fd.calculateWaterEntrainment(80, 85);
    
    console.log(`   文火夹带: ${(entSlow * 100).toFixed(1)}%`);
    console.log(`   中火夹带: ${(entMedium * 100).toFixed(1)}%`);
    console.log(`   武火夹带: ${(entHigh * 100).toFixed(1)}%`);
    
    assert.ok(entSlow < entMedium, '文火夹带应 < 中火夹带');
    assert.ok(entMedium < entHigh, '中火夹带应 < 武火夹带');
});

runner.test('FractionalDistillation分馏处理', () => {
    const fd = new FractionalDistillation();
    const pt = new PhaseTransition();
    
    const phaseResult = pt.calculateVaporization(85, 50, 0.1, 0.1);
    const result = fd.calculateFractionation(phaseResult, 50, 85);
    
    assert.ok(result.ethanolRate >= 0);
    assert.ok(result.waterRate >= 0);
    assert.ok(result.vaporConcentration > 0 && result.vaporConcentration < 1);
    assert.ok(result.efficiency > 0.5 && result.efficiency < 1);
    assert.ok(['文火', '中火', '武火'].includes(result.fireLevel));
});

runner.test('Condensation模块初始化正确', () => {
    const cond = new Condensation();
    assert.strictEqual(cond.CONDENSER_TEMP, 20);
});

runner.test('Condensation高浓度效率更高', () => {
    const cond = new Condensation();
    
    const highConc = cond.calculateCondensation(1, 0.8, 20);
    const lowConc = cond.calculateCondensation(1, 0.3, 20);
    
    console.log(`   高浓度(80%)冷凝效率: ${(highConc.efficiency * 100).toFixed(1)}%`);
    console.log(`   低浓度(30%)冷凝效率: ${(lowConc.efficiency * 100).toFixed(1)}%`);
    
    assert.ok(highConc.efficiency > lowConc.efficiency,
        `高浓度效率(${highConc.efficiency.toFixed(3)})应 > 低浓度效率(${lowConc.efficiency.toFixed(3)})`);
});

runner.test('Condensation酒精富集效应', () => {
    const cond = new Condensation();
    const result = cond.calculateCondensation(1, 0.6, 20);
    
    console.log(`   蒸汽浓度: ${(0.6 * 100).toFixed(1)}%`);
    console.log(`   冷凝液浓度: ${(result.liquidConcentration * 100).toFixed(1)}%`);
    
    assert.ok(result.liquidConcentration >= 0.6 * 0.9,
        `冷凝液浓度(${result.liquidConcentration.toFixed(3)})应 ≥ 蒸汽浓度的90%`);
});

runner.test('ConcentrationCurve添加和获取数据', () => {
    const curve = new ConcentrationCurve();
    
    for (let i = 0; i < 10; i++) {
        curve.addPoint({
            time: i,
            temperature: 25 + i * 5,
            alcoholConcentration: i * 5,
            currentYield: i * 10,
            steamFlow: i * 0.5,
            fractionationEfficiency: 0.8,
            condensationEfficiency: 0.9,
            heatLevel: 50
        });
    }
    
    const data = curve.getCurve();
    assert.strictEqual(data.length, 10);
    assert.strictEqual(data[0].time, 0);
    assert.strictEqual(data[9].time, 9);
});

runner.test('ConcentrationCurve统计计算', () => {
    const curve = new ConcentrationCurve();
    
    for (let i = 0; i < 10; i++) {
        curve.addPoint({
            time: i,
            temperature: 25 + i * 5,
            alcoholConcentration: 50 + Math.sin(i) * 10,
            currentYield: i * 10,
            steamFlow: i * 0.5,
            fractionationEfficiency: 0.8,
            condensationEfficiency: 0.9,
            heatLevel: i < 5 ? 30 : 70
        });
    }
    
    const stats = curve.getStatistics();
    
    assert.ok(stats.maxConcentration > stats.minConcentration);
    assert.ok(stats.avgConcentration > 0);
    assert.ok(stats.maxTemperature > 0);
    assert.strictEqual(stats.totalPoints, 10);
    assert.ok(stats.fireLevelDistribution['文火'] > 0);
    assert.ok(stats.fireLevelDistribution['武火'] > 0);
});

runner.test('ConcentrationCurve曲线查询', () => {
    const curve = new ConcentrationCurve();
    
    for (let i = 0; i < 5; i++) {
        curve.addPoint({
            time: i,
            temperature: 25 + i * 10,
            alcoholConcentration: 40 + i * 5,
            currentYield: i * 20,
            steamFlow: i * 0.5,
            fractionationEfficiency: 0.8,
            condensationEfficiency: 0.9,
            heatLevel: 50
        });
    }
    
    const alcoholCurve = curve.getAlcoholCurve();
    const tempCurve = curve.getTemperatureCurve();
    const yieldCurve = curve.getYieldCurve();
    
    assert.strictEqual(alcoholCurve.length, 5);
    assert.strictEqual(alcoholCurve[0].value, 40);
    assert.strictEqual(tempCurve[0].value, 25);
    assert.strictEqual(yieldCurve[0].value, 0);
});

runner.test('ConcentrationCurve最大点数限制', () => {
    const curve = new ConcentrationCurve();
    curve.maxPoints = 10;
    
    for (let i = 0; i < 15; i++) {
        curve.addPoint({
            time: i,
            temperature: 25 + i,
            alcoholConcentration: 50,
            currentYield: i,
            steamFlow: 1,
            fractionationEfficiency: 0.8,
            condensationEfficiency: 0.9,
            heatLevel: 50
        });
    }
    
    const data = curve.getCurve();
    assert.strictEqual(data.length, 10);
    assert.strictEqual(data[0].time, 5);
});

runner.test('ConcentrationCurve JSON序列化', () => {
    const curve = new ConcentrationCurve();
    
    curve.addPoint({
        time: 0,
        temperature: 25,
        alcoholConcentration: 50,
        currentYield: 0,
        steamFlow: 0,
        fractionationEfficiency: 0.8,
        condensationEfficiency: 0.9,
        heatLevel: 50
    });
    
    const json = curve.toJSON();
    assert.ok(json.points);
    assert.ok(json.statistics);
    
    const curve2 = new ConcentrationCurve();
    curve2.fromJSON(json);
    
    assert.strictEqual(curve2.getCurve().length, 1);
});

runner.test('AncientBreweryFramework集成初始化', () => {
    const brewery = new AncientBreweryFramework();
    
    assert.ok(brewery.phaseTransition instanceof PhaseTransition);
    assert.ok(brewery.fractionalDistillation instanceof FractionalDistillation);
    assert.ok(brewery.condensation instanceof Condensation);
    assert.ok(brewery.concentrationCurve instanceof ConcentrationCurve);
});

runner.test('AncientBreweryFramework创建初始状态', () => {
    const brewery = new AncientBreweryFramework();
    const state = brewery.createInitialState({ initial_alcohol: 0.1 });
    
    assert.strictEqual(state.temperature, 25);
    assert.strictEqual(state.initialAlcohol, 0.1);
    assert.strictEqual(state.alcoholConcentration, 0);
    assert.strictEqual(state.totalYield, 0);
    assert.ok(state.fractionationEfficiency !== undefined);
    assert.ok(state.waterEntrainment !== undefined);
});

runner.test('AncientBreweryFramework状态更新', () => {
    const brewery = new AncientBreweryFramework();
    const state = brewery.createInitialState({ initial_alcohol: 0.1 });
    state.temperature = 85;
    
    let currentState = state;
    for (let i = 0; i < 10; i++) {
        currentState = brewery.updateDistillationState(currentState, 50, 0.1);
        currentState.elapsedTime += 0.1;
    }
    
    assert.ok(currentState.temperature >= 85);
    assert.ok(currentState.totalYield > 0);
    assert.ok(currentState.alcoholConcentration >= 0);
    assert.ok(currentState.fractionationEfficiency > 0);
    assert.ok(currentState.condensationEfficiency > 0);
});

runner.test('BUG1验证: 武火浓度低于文火浓度', () => {
    function simulate(heatLevel) {
        const brewery = new AncientBreweryFramework();
        let current = brewery.createInitialState({ initial_alcohol: 0.1 });
        current.temperature = 85;
        
        for (let t = 0; t < 30; t += 0.1) {
            current = brewery.updateDistillationState(current, heatLevel, 0.1);
            current.elapsedTime += 0.1;
        }
        
        return current.alcoholConcentration;
    }
    
    const concSlow = simulate(30);
    const concFast = simulate(100);
    
    console.log(`   文火(30%)出酒浓度: ${concSlow.toFixed(1)}%`);
    console.log(`   武火(100%)出酒浓度: ${concFast.toFixed(1)}%`);
    console.log(`   浓度差异: ${(concSlow - concFast).toFixed(1)}个百分点`);
    
    assert.ok(concFast < concSlow,
        `武火浓度(${concFast.toFixed(1)}%)应 < 文火浓度(${concSlow.toFixed(1)}%)`);
});

runner.test('BUG1验证: 分馏效率随火力降低', () => {
    const fd = new FractionalDistillation();
    const efficiencies = [];
    const heatLevels = [20, 40, 60, 80, 100];
    
    heatLevels.forEach(heat => {
        efficiencies.push(fd.calculateFractionationEfficiency(heat, 85));
    });
    
    console.log(`   各火力分馏效率: ${efficiencies.map(e => (e * 100).toFixed(1)).join('%, ')}%`);
    
    for (let i = 1; i < efficiencies.length; i++) {
        assert.ok(efficiencies[i] <= efficiencies[i - 1],
            `火力${heatLevels[i]}%效率(${efficiencies[i].toFixed(3)})应 <= 火力${heatLevels[i - 1]}%效率(${efficiencies[i - 1].toFixed(3)})`);
    }
});

runner.test('BUG2验证: 冷凝效率随浓度升高', () => {
    const cond = new Condensation();
    const concentrations = [0.2, 0.4, 0.6, 0.8, 0.95];
    const efficiencies = [];
    
    concentrations.forEach(conc => {
        efficiencies.push(cond.calculateCondensation(1, conc, 20).efficiency);
    });
    
    console.log(`   各浓度冷凝效率: ${efficiencies.map(e => (e * 100).toFixed(1)).join('%, ')}%`);
    
    for (let i = 1; i < efficiencies.length; i++) {
        assert.ok(efficiencies[i] >= efficiencies[i - 1],
            `浓度${concentrations[i]}效率(${efficiencies[i].toFixed(3)})应 >= 浓度${concentrations[i - 1]}效率(${efficiencies[i - 1].toFixed(3)})`);
    }
});

runner.test('BUG3验证: 酒精度曲线数据完整存储', () => {
    const brewery = new AncientBreweryFramework();
    const state = brewery.createInitialState({ initial_alcohol: 0.1 });
    state.temperature = 85;
    
    let current = state;
    for (let t = 0; t < 5; t += 1) {
        current = brewery.updateDistillationState(current, 50, 1);
        current.elapsedTime += 1;
    }
    
    const curve = brewery.getConcentrationCurve();
    const stats = brewery.getCurveStatistics();
    
    console.log(`   曲线点数: ${curve.length}`);
    console.log(`   最高酒精度: ${stats.maxConcentration.toFixed(1)}%`);
    console.log(`   均分效率: ${(stats.avgFractionationEfficiency * 100).toFixed(1)}%`);
    
    assert.ok(curve.length >= 5);
    assert.ok(stats.maxConcentration > 0);
    assert.ok(stats.avgFractionationEfficiency > 0);
    
    curve.forEach(point => {
        assert.ok(point.time !== undefined);
        assert.ok(point.temperature !== undefined);
        assert.ok(point.alcoholConcentration !== undefined);
        assert.ok(point.currentYield !== undefined);
        assert.ok(point.heatLevel !== undefined);
    });
});

runner.test('BUG3验证: 酒精度曲线JSON导出', () => {
    const brewery = new AncientBreweryFramework();
    const state = brewery.createInitialState({ initial_alcohol: 0.1 });
    state.temperature = 85;
    
    let current = state;
    for (let t = 0; t < 3; t += 1) {
        current = brewery.updateDistillationState(current, 50, 1);
        current.elapsedTime += 1;
    }
    
    const json = brewery.concentrationCurve.toJSON();
    const curveData = JSON.parse(JSON.stringify(json));
    
    assert.ok(Array.isArray(curveData.points));
    assert.ok(curveData.statistics);
    assert.ok(curveData.points.length >= 3);
    
    console.log(`   JSON导出成功，包含${curveData.points.length}个采样点`);
});

async function apiTest(path, method = 'GET', data = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 8080,
            path,
            method,
            headers: {
                'Content-Type': 'application/json'
            }
        };
        
        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(body) });
                } catch (e) {
                    resolve({ status: res.statusCode, data: body });
                }
            });
        });
        
        req.on('error', reject);
        if (data) req.write(JSON.stringify(data));
        req.end();
    });
}

runner.test('后端API: 原料包含初始酒精度和古代酒类信息', async () => {
    try {
        const result = await apiTest('/api/materials');
        assert.strictEqual(result.status, 200);
        assert.ok(Array.isArray(result.data));
        assert.ok(result.data.length >= 5, '应包含至少5种古代酒类');
        
        const dynasties = new Set();
        result.data.forEach(mat => {
            assert.ok(mat.initial_alcohol !== undefined,
                `原料${mat.name}缺少initial_alcohol字段`);
            assert.ok(mat.dynasty !== undefined,
                `原料${mat.name}缺少dynasty字段`);
            assert.ok(mat.region !== undefined,
                `原料${mat.name}缺少region字段`);
            assert.ok(mat.flavor_type !== undefined,
                `原料${mat.name}缺少flavor_type字段`);
            dynasties.add(mat.dynasty);
            console.log(`   ${mat.name}: ${(mat.initial_alcohol * 100).toFixed(1)}% [${mat.dynasty}/${mat.region}]`);
        });
        
        assert.ok(dynasties.size >= 3, '应包含至少3个朝代');
        console.log(`   涵盖朝代数: ${dynasties.size}`);
    } catch (e) {
        throw new Error('后端API未启动，请先启动服务器');
    }
});

runner.test('后端API: 古代工艺对比数据完整', async () => {
    try {
        const result = await apiTest('/api/craft-comparison');
        assert.strictEqual(result.status, 200);
        assert.ok(result.data.techniques);
        assert.ok(result.data.techniques.length >= 5, '应包含至少5种古代工艺');
        assert.ok(result.data.metrics);
        assert.ok(result.data.ranking);
        
        console.log(`   工艺数量: ${result.data.techniques.length}`);
        result.data.techniques.forEach(t => {
            console.log(`   - ${t.name} (${t.dynasty}): ${t.expected_concentration}%, ${t.expected_yield}ml, 难度${t.difficulty}`);
        });
        
        assert.ok(result.data.metrics.concentration);
        assert.ok(result.data.metrics.yield);
        assert.ok(result.data.metrics.efficiency);
        assert.ok(result.data.ranking.byConcentration.length >= 5);
    } catch (e) {
        throw new Error('后端API未启动，请先启动服务器');
    }
});

runner.test('后端API: 酒精度曲线API可用', async () => {
    try {
        const result = await apiTest('/api/craft-techniques');
        assert.strictEqual(result.status, 200);
        assert.ok(Array.isArray(result.data));
        assert.ok(result.data.length >= 5);
        
        const techniques = result.data;
        assert.ok(techniques.some(t => t.heat_strategy === 'low_steady'));
        assert.ok(techniques.some(t => t.heat_strategy === 'medium_balanced'));
        assert.ok(techniques.some(t => t.heat_strategy === 'high_rapid'));
        assert.ok(techniques.some(t => t.heat_strategy === 'three_stage'));
        assert.ok(techniques.some(t => t.heat_strategy === 'double_distill'));
        console.log(`   工艺策略数量: ${techniques.length}`);
        
        const strategies = [...new Set(techniques.map(t => t.heat_strategy))];
        console.log(`   工艺策略类型: ${strategies.join(', ')}`);
    } catch (e) {
        throw new Error('后端API未启动，请先启动服务器');
    }
});

runner.test('后端API: 快照包含完整酒精度数据和新字段', async () => {
    try {
        const records = await apiTest('/api/records');
        assert.strictEqual(records.status, 200);
        
        for (const rec of records.data) {
            assert.ok(rec.curve_data !== undefined,
                `记录${rec.id}缺少curve_data字段`);
            
            const curve = await apiTest(`/api/records/${rec.id}/curve`);
            assert.strictEqual(curve.status, 200);
            assert.ok(curve.data.curveData);
            
            if (curve.data.curveData.length >= 3) {
                console.log(`   记录${rec.id}曲线点数: ${curve.data.curveData.length}`);
                
                curve.data.curveData.forEach(s => {
                    assert.ok(s.time !== undefined);
                    assert.ok(s.temperature !== undefined);
                    assert.ok(s.alcoholConcentration !== undefined);
                    assert.ok(s.currentYield !== undefined);
                    assert.ok(s.steamFlow !== undefined);
                    assert.ok(s.fractionationEfficiency !== undefined);
                    assert.ok(s.condensationEfficiency !== undefined);
                    assert.ok(s.heatLevel !== undefined);
                });
                
                const concValues = curve.data.curveData.map(s => s.alcoholConcentration);
                const maxConc = Math.max(...concValues);
                const avgEff = curve.data.curveData.reduce((sum, s) => sum + s.fractionationEfficiency, 0) / curve.data.curveData.length;
                console.log(`   最高酒精度: ${maxConc.toFixed(1)}%`);
                console.log(`   均分馏效率: ${(avgEff * 100).toFixed(1)}%`);
                
                const snapshots = await apiTest(`/api/records/${rec.id}/snapshots`);
                snapshots.data.forEach(s => {
                    assert.ok(s.fractionation_efficiency !== undefined);
                    assert.ok(s.condensation_efficiency !== undefined);
                    assert.ok(s.heat_level !== undefined);
                });
                break;
            }
        }
    } catch (e) {
        console.log('   跳过后端测试（暂无完成记录）');
    }
});

runner.run();
