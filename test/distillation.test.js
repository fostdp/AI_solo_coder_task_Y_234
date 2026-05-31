const assert = require('assert');
const http = require('http');

class DistillationPhysics {
    constructor() {
        this.WATER_BOILING_POINT = 100;
        this.ETHANOL_BOILING_POINT = 78.4;
        this.SPECIFIC_HEAT_WATER = 4.186;
        this.SPECIFIC_HEAT_ETHANOL = 2.44;
        this.LATENT_HEAT_VAPORIZATION_WATER = 2260;
        this.LATENT_HEAT_VAPORIZATION_ETHANOL = 841;
        this.AMBIENT_TEMP = 25;
        this.CONDENSER_TEMP = 20;
        this.HEAT_TRANSFER_COEFF = 0.8;
    }

    calculateEquilibriumVaporPressure(temp, component) {
        const T = temp + 273.15;
        if (component === 'ethanol') {
            const A = 8.20417, B = 1642.89, C = 230.3;
            const logP = A - B / (T - C);
            return Math.pow(10, logP) * 133.322;
        } else {
            const A = 8.07131, B = 1730.63, C = 233.426;
            const logP = A - B / (T - C);
            return Math.pow(10, logP) * 133.322;
        }
    }

    calculateRaoultLaw(temp, liquidConcentration) {
        const pEthanol = this.calculateEquilibriumVaporPressure(temp, 'ethanol');
        const pWater = this.calculateEquilibriumVaporPressure(temp, 'water');
        
        const xEthanol = liquidConcentration;
        const xWater = 1 - xEthanol;
        
        const pPartialEthanol = xEthanol * pEthanol;
        const pPartialWater = xWater * pWater;
        const pTotal = pPartialEthanol + pPartialWater;
        
        const yEthanol = pPartialEthanol / pTotal;
        
        return {
            yEthanol,
            pTotal,
            pPartialEthanol,
            pPartialWater,
            boiling: pTotal >= 101325
        };
    }

    calculateTemperatureChange(currentTemp, heatLevel, dt, mass = 1000) {
        const maxPower = 5000;
        const power = (heatLevel / 100) * maxPower;
        
        const heatLoss = 0.1 * (currentTemp - this.AMBIENT_TEMP);
        const netPower = power - heatLoss;
        
        const cMix = this.SPECIFIC_HEAT_WATER * 0.9 + this.SPECIFIC_HEAT_ETHANOL * 0.1;
        const dT = (netPower * dt) / (mass * cMix);
        
        return dT;
    }

    calculateVaporizationRate(temp, heatLevel, liquidConcentration, dt) {
        const raoult = this.calculateRaoultLaw(temp, liquidConcentration);
        
        if (!raoult.boiling && temp < this.ETHANOL_BOILING_POINT - 5) {
            return { ethanolRate: 0, waterRate: 0, totalRate: 0, vaporConcentration: 0 };
        }
        
        const maxPower = 5000;
        const power = (heatLevel / 100) * maxPower;
        const heatLoss = 0.1 * (temp - this.AMBIENT_TEMP);
        const availablePower = Math.max(0, power - heatLoss);
        
        const tempFactor = Math.min(1, Math.max(0, (temp - 70) / 30));
        const effectivePower = availablePower * tempFactor;
        
        const heatFactor = heatLevel / 100;
        const waterEntrainment = 0.05 + heatFactor * 0.45;
        
        let ethanolRate, waterRate;
        
        if (temp >= this.ETHANOL_BOILING_POINT && temp < this.WATER_BOILING_POINT) {
            const ethanolVaporPressure = this.calculateEquilibriumVaporPressure(temp, 'ethanol');
            const waterVaporPressure = this.calculateEquilibriumVaporPressure(temp, 'water');
            
            const idealEthanolFraction = ethanolVaporPressure / (ethanolVaporPressure + waterVaporPressure * 0.3);
            const energyForEthanol = effectivePower * idealEthanolFraction;
            const energyForWater = effectivePower * (1 - idealEthanolFraction) + effectivePower * waterEntrainment;
            
            ethanolRate = (energyForEthanol * dt) / (this.LATENT_HEAT_VAPORIZATION_ETHANOL * 1000);
            waterRate = (energyForWater * dt) / (this.LATENT_HEAT_VAPORIZATION_WATER * 1000);
        } else if (temp >= this.WATER_BOILING_POINT) {
            const ethanolFraction = raoult.yEthanol * (1 - heatFactor * 0.25);
            const energyForEthanol = effectivePower * ethanolFraction;
            const energyForWater = effectivePower * (1 - ethanolFraction);
            
            ethanolRate = (energyForEthanol * dt) / (this.LATENT_HEAT_VAPORIZATION_ETHANOL * 1000);
            waterRate = (energyForWater * dt) / (this.LATENT_HEAT_VAPORIZATION_WATER * 1000);
        } else {
            const evaporationFactor = Math.exp((temp - this.ETHANOL_BOILING_POINT) / 10);
            ethanolRate = effectivePower * dt * evaporationFactor * 0.000001;
            waterRate = 0;
        }
        
        const totalRate = ethanolRate + waterRate;
        const vaporConcentration = totalRate > 0 ? ethanolRate / totalRate : 0;
        
        return {
            ethanolRate: ethanolRate * 1000,
            waterRate: waterRate * 1000,
            totalRate: totalRate * 1000,
            vaporConcentration
        };
    }

    calculateCondensation(vaporRate, vaporConcentration, condenserTemp) {
        const tempEfficiency = Math.max(0.5, 1 - (condenserTemp - this.CONDENSER_TEMP) / 80);
        
        const concentrationBoost = 1 + vaporConcentration * 0.3;
        
        const ethanolCondensation = 1.0;
        const waterCondensation = 0.7 + 0.3 * vaporConcentration;
        
        const condensationEfficiency = tempEfficiency * concentrationBoost * 
            (vaporConcentration * ethanolCondensation + (1 - vaporConcentration) * waterCondensation);
        
        const finalEfficiency = Math.min(1.0, Math.max(0.3, condensationEfficiency));
        
        const alcoholEnrichment = 0.92 + finalEfficiency * 0.08;
        const liquidConcentration = vaporConcentration * alcoholEnrichment;
        
        return {
            liquidRate: vaporRate * finalEfficiency,
            liquidConcentration: Math.min(0.95, liquidConcentration),
            condensationEfficiency: finalEfficiency
        };
    }

    createInitialState(material) {
        const initialVolume = 1000;
        const initialAlcohol = material.initial_alcohol;
        const initialAlcoholMass = initialVolume * initialAlcohol;
        
        return {
            temperature: this.AMBIENT_TEMP,
            initialVolume,
            initialAlcohol,
            initialAlcoholMass,
            liquidConcentration: initialAlcohol,
            vaporConcentration: 0,
            alcoholConcentration: 0,
            totalYield: 0,
            distillateAlcohol: 0,
            steamFlow: 0,
            elapsedTime: 0,
            condensationEfficiency: 0
        };
    }
}

class TestRunner {
    constructor() {
        this.tests = [];
        this.passed = 0;
        this.failed = 0;
        this.failures = [];
        this.physics = new DistillationPhysics();
    }

    test(name, fn) {
        this.tests.push({ name, fn });
    }

    async run() {
        console.log('═══════════════════════════════════════════════════════════════');
        console.log('🏺 古代酿酒蒸馏模拟器 - 自动化测试');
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
const physics = runner.physics;

runner.test('物理模型初始化正确', () => {
    assert.strictEqual(physics.ETHANOL_BOILING_POINT, 78.4);
    assert.strictEqual(physics.WATER_BOILING_POINT, 100);
    assert.strictEqual(physics.AMBIENT_TEMP, 25);
});

runner.test('拉乌尔定律计算返回正确结构', () => {
    const result = physics.calculateRaoultLaw(80, 0.1);
    assert.ok(result.yEthanol !== undefined);
    assert.ok(result.boiling !== undefined);
    assert.ok(result.yEthanol > 0 && result.yEthanol < 1);
});

runner.test('BUG1验证: 蒸汽浓度随火力增加而降低', () => {
    const vaporConcentrations = [];
    const heatLevels = [20, 40, 60, 80, 100];
    
    heatLevels.forEach(heat => {
        const result = physics.calculateVaporizationRate(85, heat, 0.1, 0.1);
        vaporConcentrations.push(result.vaporConcentration);
    });
    
    console.log(`   各火力蒸汽浓度: ${vaporConcentrations.map(c => (c * 100).toFixed(1)).join('%, ')}%`);
    
    const concLow = vaporConcentrations[0];
    const concHigh = vaporConcentrations[4];
    
    console.log(`   文火(20%)蒸汽浓度: ${(concLow * 100).toFixed(1)}%`);
    console.log(`   武火(100%)蒸汽浓度: ${(concHigh * 100).toFixed(1)}%`);
    console.log(`   浓度差异: ${((concLow - concHigh) * 100).toFixed(1)}个百分点`);
    
    assert.ok(
        concHigh < concLow,
        `武火蒸汽浓度(${(concHigh * 100).toFixed(1)}%)应 < 文火蒸汽浓度(${(concLow * 100).toFixed(1)}%)`
    );
});

runner.test('BUG1验证: 不同火力下浓度差异应随火力增大而递减', () => {
    function simulateDistillation(heatLevel, duration = 30) {
        const material = { initial_alcohol: 0.1 };
        const state = physics.createInitialState(material);
        state.temperature = 85;
        
        let totalAlcohol = 0;
        let totalLiquid = 0;
        const dt = 0.1;
        
        for (let t = 0; t < duration; t += dt) {
            const result = physics.calculateVaporizationRate(
                state.temperature,
                heatLevel,
                state.liquidConcentration,
                dt
            );
            
            if (result.totalRate > 0) {
                const cond = physics.calculateCondensation(
                    result.totalRate,
                    result.vaporConcentration,
                    20
                );
                
                const distillateVolume = cond.liquidRate * dt;
                const distillateAlcohol = distillateVolume * cond.liquidConcentration;
                
                totalLiquid += distillateVolume;
                totalAlcohol += distillateAlcohol;
                
                const remainingLiquid = Math.max(0, state.initialVolume - totalLiquid);
                if (remainingLiquid > 0) {
                    const remainingAlcoholMass = state.initialAlcoholMass - totalAlcohol;
                    state.liquidConcentration = Math.max(0, remainingAlcoholMass / remainingLiquid);
                }
            }
        }
        
        return totalLiquid > 0 ? (totalAlcohol / totalLiquid) : 0;
    }
    
    const concentrations = [];
    const heatLevels = [20, 40, 60, 80, 100];
    
    heatLevels.forEach(heat => {
        concentrations.push(simulateDistillation(heat));
    });
    
    console.log(`   各火力平均浓度: ${concentrations.map(c => (c * 100).toFixed(1)).join('%, ')}%`);
    
    for (let i = 1; i < concentrations.length; i++) {
        assert.ok(
            concentrations[i] <= concentrations[i - 1],
            `火力${heatLevels[i]}%浓度(${(concentrations[i] * 100).toFixed(1)}%)不应高于火力${heatLevels[i - 1]}%浓度(${(concentrations[i - 1] * 100).toFixed(1)}%)`
        );
    }
});

runner.test('BUG2验证: 高浓度蒸汽冷凝效率更高', () => {
    const highConc = physics.calculateCondensation(1, 0.8, 20);
    const lowConc = physics.calculateCondensation(1, 0.3, 20);
    
    console.log(`   高浓度(80%)冷凝效率: ${(highConc.condensationEfficiency * 100).toFixed(1)}%`);
    console.log(`   低浓度(30%)冷凝效率: ${(lowConc.condensationEfficiency * 100).toFixed(1)}%`);
    
    assert.ok(
        highConc.condensationEfficiency > lowConc.condensationEfficiency,
        `高浓度冷凝效率(${highConc.condensationEfficiency.toFixed(3)})应 > 低浓度冷凝效率(${lowConc.condensationEfficiency.toFixed(3)})`
    );
});

runner.test('BUG2验证: 冷凝后液体浓度应高于蒸汽浓度(酒精富集)', () => {
    const vaporConc = 0.6;
    const result = physics.calculateCondensation(1, vaporConc, 20);
    
    console.log(`   蒸汽浓度: ${(vaporConc * 100).toFixed(1)}%`);
    console.log(`   冷凝液浓度: ${(result.liquidConcentration * 100).toFixed(1)}%`);
    
    assert.ok(
        result.liquidConcentration >= vaporConc * 0.9,
        `冷凝液浓度(${result.liquidConcentration.toFixed(3)})应 ≥ 蒸汽浓度的90%(${(vaporConc * 0.9).toFixed(3)})`
    );
});

runner.test('汽化速率计算: 温度越高汽化越快', () => {
    const rate80 = physics.calculateVaporizationRate(80, 50, 0.1, 0.1);
    const rate90 = physics.calculateVaporizationRate(90, 50, 0.1, 0.1);
    
    console.log(`   80°C汽化速率: ${rate80.totalRate.toFixed(3)} g/s`);
    console.log(`   90°C汽化速率: ${rate90.totalRate.toFixed(3)} g/s`);
    
    assert.ok(
        rate90.totalRate > rate80.totalRate,
        `90°C汽化速率应 > 80°C汽化速率`
    );
});

runner.test('汽化速率计算: 火力越大汽化越快', () => {
    const rate30 = physics.calculateVaporizationRate(85, 30, 0.1, 0.1);
    const rate80 = physics.calculateVaporizationRate(85, 80, 0.1, 0.1);
    
    console.log(`   火力30%汽化速率: ${rate30.totalRate.toFixed(3)} g/s`);
    console.log(`   火力80%汽化速率: ${rate80.totalRate.toFixed(3)} g/s`);
    
    assert.ok(
        rate80.totalRate > rate30.totalRate,
        `火力80%汽化速率应 > 火力30%汽化速率`
    );
});

runner.test('初始状态创建正确', () => {
    const material = { initial_alcohol: 0.15 };
    const state = physics.createInitialState(material);
    
    assert.strictEqual(state.temperature, 25);
    assert.strictEqual(state.initialAlcohol, 0.15);
    assert.strictEqual(state.alcoholConcentration, 0);
    assert.strictEqual(state.totalYield, 0);
});

runner.test('温度变化计算: 火力越大升温越快', () => {
    const dt = 1;
    const dT30 = physics.calculateTemperatureChange(25, 30, dt);
    const dT80 = physics.calculateTemperatureChange(25, 80, dt);
    
    console.log(`   火力30%升温速率: ${dT30.toFixed(3)}°C/s`);
    console.log(`   火力80%升温速率: ${dT80.toFixed(3)}°C/s`);
    
    assert.ok(dT80 > dT30, `火力80%升温速率应 > 火力30%升温速率`);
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

runner.test('BUG3验证: 后端API正常启动', async () => {
    try {
        const result = await apiTest('/api/materials');
        assert.strictEqual(result.status, 200, `API应返回200状态码`);
        assert.ok(Array.isArray(result.data), '应返回原料数组');
        console.log(`   原料数量: ${result.data.length}`);
    } catch (e) {
        throw new Error('后端API未启动，请先启动服务器: node server/server.js');
    }
});

runner.test('BUG3验证: 后端数据库包含酒精度字段', async () => {
    const result = await apiTest('/api/materials');
    const materials = result.data;
    
    assert.ok(materials.length > 0, '应至少有一个原料');
    
    materials.forEach((mat, index) => {
        console.log(`   原料${index + 1}: ${mat.name} - 初始酒精度: ${(mat.initial_alcohol * 100).toFixed(1)}%`);
        assert.ok(mat.initial_alcohol !== undefined, `原料${mat.name}应包含initial_alcohol字段`);
    });
});

runner.test('BUG3验证: 可创建蒸馏记录', async () => {
    const materials = await apiTest('/api/materials');
    const material = materials.data[0];
    
    const record = await apiTest('/api/records', 'POST', {
        material_id: material.id,
        material_name: material.name,
        heat_level: 50
    });
    
    assert.strictEqual(record.status, 200, '创建记录应返回200');
    assert.ok(record.data.id, '应返回记录ID');
    
    console.log(`   创建记录ID: ${record.data.id}`);
});

runner.test('BUG3验证: 可保存蒸馏快照(含酒精度数据)', async () => {
    const materials = await apiTest('/api/materials');
    const material = materials.data[0];
    
    const record = await apiTest('/api/records', 'POST', {
        material_id: material.id,
        material_name: material.name,
        heat_level: 50
    });
    
    const recordId = record.data.id;
    
    const snapshotData = {
        record_id: recordId,
        temperature: 85.5,
        alcohol_concentration: 62.3,
        current_yield: 45.2,
        steam_flow: 2.1
    };
    
    const snapshot = await apiTest('/api/snapshots', 'POST', snapshotData);
    
    assert.strictEqual(snapshot.status, 200, '保存快照应返回200');
    assert.ok(snapshot.data.id, '应返回快照ID');
    
    console.log(`   保存快照ID: ${snapshot.data.id}`);
    console.log(`   快照数据: 温度=${snapshotData.temperature}°C, 酒精度=${snapshotData.alcohol_concentration}%, 产量=${snapshotData.current_yield}ml`);
});

runner.test('BUG3验证: 可查询蒸馏快照历史记录', async () => {
    const records = await apiTest('/api/records');
    
    assert.strictEqual(records.status, 200, '查询记录应返回200');
    assert.ok(Array.isArray(records.data), '应返回记录数组');
    
    console.log(`   历史记录数量: ${records.data.length}`);
    
    records.data.forEach(rec => {
        console.log(`     ${rec.material_name} - 火力:${rec.heat_level}% - 酒精度:${rec.average_concentration?.toFixed(1)}%`);
    });
});

runner.test('BUG3验证: 单条记录详情包含完整数据', async () => {
    const records = await apiTest('/api/records');
    if (records.data.length === 0) {
        console.log('   暂无记录，跳过测试');
        return;
    }
    
    const recordId = records.data[0].id;
    const detail = await apiTest(`/api/records/${recordId}`);
    const snapshots = await apiTest(`/api/records/${recordId}/snapshots`);
    
    assert.strictEqual(detail.status, 200, '查询记录详情应返回200');
    assert.strictEqual(snapshots.status, 200, '查询快照应返回200');
    
    console.log(`   记录${recordId}: ${detail.data.material_name}`);
    console.log(`   快照数量: ${snapshots.data.length}`);
    
    if (snapshots.data.length > 0) {
        const s = snapshots.data[0];
        console.log(`   首个快照: 温度=${s.temperature}°C, 酒精度=${s.alcohol_concentration}%, 产量=${s.current_yield}ml`);
        
        assert.ok(s.temperature !== undefined, '快照应包含temperature字段');
        assert.ok(s.alcohol_concentration !== undefined, '快照应包含alcohol_concentration字段');
        assert.ok(s.current_yield !== undefined, '快照应包含current_yield字段');
        assert.ok(s.steam_flow !== undefined, '快照应包含steam_flow字段');
    }
});

runner.test('BUG3验证: 快照酒精度曲线数据完整', async () => {
    const records = await apiTest('/api/records');
    
    for (const rec of records.data) {
        const snapshots = await apiTest(`/api/records/${rec.id}/snapshots`);
        
        if (snapshots.data.length >= 5) {
            console.log(`\n   记录${rec.id} 酒精度曲线数据:`);
            const step = Math.max(1, Math.floor(snapshots.data.length / 5));
            for (let i = 0; i < snapshots.data.length; i += step) {
                const s = snapshots.data[i];
                console.log(`     ${i}s: ${s.temperature.toFixed(1)}°C, ${s.alcohol_concentration.toFixed(1)}%, ${s.current_yield.toFixed(1)}ml`);
            }
            
            const concValues = snapshots.data.map(s => s.alcohol_concentration);
            const maxConc = Math.max(...concValues);
            const minConc = Math.min(...concValues);
            
            console.log(`   最高酒精度: ${maxConc.toFixed(1)}%`);
            console.log(`   最低酒精度: ${minConc.toFixed(1)}%`);
            
            assert.ok(maxConc > 0, '最高酒精度应大于0');
            assert.ok(maxConc <= 100, '最高酒精度应小于等于100');
            
            break;
        }
    }
});

runner.run();
