class DistillationApp {
    constructor() {
        this.brewery = new AncientBreweryFramework();
        this.canvas = document.getElementById('distillation-canvas');
        this.renderer = new DistillationRenderer(this.canvas);
        
        this.chartCanvas = document.getElementById('monitor-chart');
        this.chartCtx = this.chartCanvas.getContext('2d');
        
        this.materials = [];
        this.craftTechniques = [];
        this.selectedMaterial = null;
        this.selectedTechnique = null;
        this.heatLevel = 50;
        this.state = null;
        this.isRunning = false;
        this.animationId = null;
        this.lastTime = 0;
        this.recordId = null;
        this.snapshotTimer = 0;
        this.curveSaveTimer = 0;
        
        this.init();
    }

    async init() {
        await Promise.all([
            this.loadMaterials(),
            this.loadCraftTechniques()
        ]);
        this.setupEventListeners();
        this.loadHistory();
        this.state = this.brewery.createInitialState({ initial_alcohol: 0 });
        this.updateHeatLevelDisplay();
        this.render();
        this.drawChart();
    }

    async loadMaterials() {
        try {
            const response = await fetch('/api/materials');
            this.materials = await response.json();
            
            const select = document.getElementById('material-select');
            select.innerHTML = '<option value="">请选择原料...</option>';
            
            let currentDynasty = '';
            let optGroup = null;
            
            this.materials.forEach(material => {
                if (material.dynasty !== currentDynasty) {
                    currentDynasty = material.dynasty;
                    optGroup = document.createElement('optgroup');
                    optGroup.label = currentDynasty;
                    select.appendChild(optGroup);
                }
                
                const option = document.createElement('option');
                option.value = material.id;
                option.textContent = material.name;
                option.dataset.initialAlcohol = material.initial_alcohol;
                option.dataset.sugarContent = material.sugar_content;
                option.dataset.description = material.description;
                option.dataset.dynasty = material.dynasty;
                option.dataset.region = material.region;
                option.dataset.flavorType = material.flavor_type;
                option.dataset.typicalLiquor = material.typical_liquor;
                optGroup.appendChild(option);
            });
        } catch (error) {
            console.error('加载原料失败:', error);
        }
    }

    async loadCraftTechniques() {
        try {
            const response = await fetch('/api/craft-techniques');
            this.craftTechniques = await response.json();
            
            const select = document.getElementById('craft-select');
            select.innerHTML = '<option value="">自由控制</option>';
            
            this.craftTechniques.forEach(technique => {
                const option = document.createElement('option');
                option.value = technique.id;
                option.textContent = `${technique.name} (${technique.dynasty})`;
                option.dataset.description = technique.description;
                option.dataset.heatStrategy = technique.heat_strategy;
                option.dataset.optimalMaterial = technique.optimal_material;
                option.dataset.expectedConcentration = technique.expected_concentration;
                option.dataset.expectedYield = technique.expected_yield;
                option.dataset.difficulty = technique.difficulty;
                select.appendChild(option);
            });
        } catch (error) {
            console.error('加载工艺失败:', error);
        }
    }

    setupEventListeners() {
        document.getElementById('material-select').addEventListener('change', (e) => {
            const selectedId = e.target.value;
            if (selectedId) {
                this.selectedMaterial = this.materials.find(m => m.id === parseInt(selectedId));
                document.getElementById('material-desc').textContent = this.selectedMaterial.description;
                
                const tagsHtml = `
                    <span class="material-tag">${this.selectedMaterial.dynasty}</span>
                    <span class="material-tag">${this.selectedMaterial.region}</span>
                    <span class="material-tag">${this.selectedMaterial.flavor_type}</span>
                    <span class="material-tag">${this.selectedMaterial.typical_liquor}</span>
                `;
                document.getElementById('material-tags').innerHTML = tagsHtml;
                
                if (!this.isRunning) {
                    this.state = this.brewery.createInitialState(this.selectedMaterial);
                    this.updateDisplay();
                    this.render();
                }
            } else {
                this.selectedMaterial = null;
                document.getElementById('material-desc').textContent = '';
                document.getElementById('material-tags').innerHTML = '';
            }
        });

        document.getElementById('craft-select').addEventListener('change', (e) => {
            const selectedId = e.target.value;
            if (selectedId) {
                this.selectedTechnique = this.craftTechniques.find(t => t.id === parseInt(selectedId));
                document.getElementById('craft-desc').textContent = this.selectedTechnique.description;
                
                if (!this.isRunning) {
                    const strategy = this.selectedTechnique.heat_strategy;
                    if (strategy === 'low_steady') this.heatLevel = 25;
                    else if (strategy === 'medium_balanced') this.heatLevel = 55;
                    else if (strategy === 'high_rapid') this.heatLevel = 85;
                    else if (strategy === 'three_stage') this.heatLevel = 60;
                    else if (strategy === 'double_distill') this.heatLevel = 45;
                    else if (strategy === 'blend_adjust') this.heatLevel = 50;
                    
                    document.getElementById('heat-slider').value = this.heatLevel;
                    document.getElementById('heat-value').textContent = this.heatLevel;
                    this.updateHeatLevelDisplay();
                }
            } else {
                this.selectedTechnique = null;
                document.getElementById('craft-desc').textContent = '';
            }
        });

        document.getElementById('heat-slider').addEventListener('input', (e) => {
            this.heatLevel = parseInt(e.target.value);
            document.getElementById('heat-value').textContent = this.heatLevel;
            this.updateHeatLevelDisplay();
            if (this.isRunning) {
                this.render();
            }
        });

        document.getElementById('start-btn').addEventListener('click', () => this.startDistillation());
        document.getElementById('stop-btn').addEventListener('click', () => this.stopDistillation());
        document.getElementById('reset-btn').addEventListener('click', () => this.reset());
    }

    updateHeatLevelDisplay() {
        const tag = document.getElementById('heat-level-tag');
        const efficiency = this.brewery.fractionalDistillation.calculateFractionationEfficiency(this.heatLevel, 85);
        
        if (this.heatLevel < 40) {
            tag.textContent = '文火';
            tag.className = 'heat-level-tag heat-slow';
        } else if (this.heatLevel < 70) {
            tag.textContent = '中火';
            tag.className = 'heat-level-tag heat-medium';
        } else {
            tag.textContent = '武火';
            tag.className = 'heat-level-tag heat-fast';
        }
        
        document.getElementById('heat-efficiency-text').textContent = `分馏效率: ${(efficiency * 100).toFixed(1)}%`;
        document.getElementById('heat-efficiency-fill').style.width = `${efficiency * 100}%`;
        
        if (efficiency > 0.8) {
            document.getElementById('heat-efficiency-fill').style.background = 'linear-gradient(90deg, #27ae60, #2ecc71)';
        } else if (efficiency > 0.6) {
            document.getElementById('heat-efficiency-fill').style.background = 'linear-gradient(90deg, #f39c12, #e67e22)';
        } else {
            document.getElementById('heat-efficiency-fill').style.background = 'linear-gradient(90deg, #e74c3c, #c0392b)';
        }
    }

    async startDistillation() {
        if (!this.selectedMaterial) {
            alert('请先选择蒸馏原料！');
            return;
        }

        if (this.isRunning) return;

        try {
            const response = await fetch('/api/records', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    material_id: this.selectedMaterial.id,
                    material_name: this.selectedMaterial.name,
                    heat_level: this.heatLevel,
                    technique_id: this.selectedTechnique ? this.selectedTechnique.id : null,
                    technique_name: this.selectedTechnique ? this.selectedTechnique.name : null,
                    curve_data: '[]'
                })
            });
            
            const data = await response.json();
            this.recordId = data.id;
        } catch (error) {
            console.error('创建记录失败:', error);
        }

        this.brewery.resetCurve();
        this.state = this.brewery.createInitialState(this.selectedMaterial);
        this.isRunning = true;
        this.snapshotTimer = 0;
        this.curveSaveTimer = 0;

        document.getElementById('start-btn').disabled = true;
        document.getElementById('stop-btn').disabled = false;
        document.getElementById('material-select').disabled = true;
        document.getElementById('craft-select').disabled = true;
        document.getElementById('canvas-overlay').classList.add('hidden');

        this.lastTime = performance.now();
        this.animate();
    }

    async stopDistillation() {
        if (!this.isRunning) return;

        this.isRunning = false;
        
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }

        const curveData = this.brewery.getConcentrationCurve();

        if (this.recordId) {
            try {
                await fetch(`/api/records/${this.recordId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        total_yield: this.state.totalYield,
                        average_concentration: this.state.alcoholConcentration,
                        status: 'completed',
                        curve_data: JSON.stringify(curveData)
                    })
                });
            } catch (error) {
                console.error('更新记录失败:', error);
            }
        }

        document.getElementById('start-btn').disabled = false;
        document.getElementById('stop-btn').disabled = true;
        document.getElementById('material-select').disabled = false;
        document.getElementById('craft-select').disabled = false;
        document.getElementById('status-value').textContent = '已完成';

        this.drawChart();
        this.updateCurveStats();
        this.loadHistory();
        this.loadCraftComparison();
    }

    async saveCurveData() {
        if (!this.recordId) return;
        
        const curveData = this.brewery.getConcentrationCurve();
        
        try {
            await fetch(`/api/records/${this.recordId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    curve_data: JSON.stringify(curveData)
                })
            });
        } catch (error) {
            console.error('保存曲线数据失败:', error);
        }
    }

    async reset() {
        if (this.isRunning) {
            await this.stopDistillation();
        }

        this.recordId = null;
        this.selectedMaterial = null;
        this.selectedTechnique = null;
        this.heatLevel = 50;
        
        this.brewery.resetCurve();
        
        document.getElementById('material-select').value = '';
        document.getElementById('material-desc').textContent = '';
        document.getElementById('material-tags').innerHTML = '';
        document.getElementById('craft-select').value = '';
        document.getElementById('craft-desc').textContent = '';
        document.getElementById('heat-slider').value = 50;
        document.getElementById('heat-value').textContent = '50';
        document.getElementById('canvas-overlay').classList.remove('hidden');
        document.getElementById('status-value').textContent = '待机';
        document.getElementById('stat-max-conc').textContent = '--';
        document.getElementById('stat-avg-eff').textContent = '--';
        document.getElementById('stat-points').textContent = '0';

        this.state = this.brewery.createInitialState({ initial_alcohol: 0 });
        this.renderer.reset();
        this.updateHeatLevelDisplay();
        this.updateDisplay();
        this.render();
        this.drawChart();
    }

    animate(currentTime = performance.now()) {
        if (!this.isRunning) return;

        const dt = Math.min((currentTime - this.lastTime) / 1000, 0.1);
        this.lastTime = currentTime;

        if (this.selectedTechnique && this.selectedTechnique.heat_strategy === 'three_stage') {
            const time = this.state.elapsedTime;
            if (time < 30) {
                this.heatLevel = 75;
            } else if (time < 120) {
                this.heatLevel = 50;
            } else {
                this.heatLevel = 85;
            }
            document.getElementById('heat-slider').value = this.heatLevel;
            document.getElementById('heat-value').textContent = this.heatLevel;
        }

        this.state = this.brewery.updateDistillationState(this.state, this.heatLevel, dt);
        this.state.elapsedTime += dt;

        this.snapshotTimer += dt;
        if (this.snapshotTimer >= 1 && this.recordId) {
            this.snapshotTimer = 0;
            this.saveSnapshot();
        }

        this.curveSaveTimer += dt;
        if (this.curveSaveTimer >= 5 && this.recordId) {
            this.curveSaveTimer = 0;
            this.saveCurveData();
        }

        this.updateHeatLevelDisplay();
        this.updateDisplay();
        this.render();
        this.updateChart();
        this.updateCurveStats();

        if (this.state.totalYield >= 500 || this.state.elapsedTime > 600) {
            this.stopDistillation();
            return;
        }

        this.animationId = requestAnimationFrame((t) => this.animate(t));
    }

    async saveSnapshot() {
        if (!this.recordId) return;

        try {
            await fetch('/api/snapshots', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    record_id: this.recordId,
                    temperature: this.state.temperature,
                    alcohol_concentration: this.state.alcoholConcentration,
                    current_yield: this.state.totalYield,
                    steam_flow: this.state.steamFlow,
                    fractionation_efficiency: this.state.fractionationEfficiency || 0,
                    condensation_efficiency: this.state.condensationEfficiency || 0,
                    heat_level: this.heatLevel
                })
            });
        } catch (error) {
            console.error('保存快照失败:', error);
        }
    }

    updateDisplay() {
        document.getElementById('temp-value').textContent = `${this.state.temperature.toFixed(1)}°C`;
        document.getElementById('alcohol-value').textContent = `${this.state.alcoholConcentration.toFixed(1)}%`;
        document.getElementById('yield-value').textContent = `${this.state.totalYield.toFixed(1)} ml`;
        document.getElementById('steam-value').textContent = `${this.state.steamFlow.toFixed(2)} g/s`;
        document.getElementById('fractionation-value').textContent = this.state.fractionationEfficiency ? 
            `${(this.state.fractionationEfficiency * 100).toFixed(1)}%` : '--';
        document.getElementById('condensation-value').textContent = this.state.condensationEfficiency ? 
            `${(this.state.condensationEfficiency * 100).toFixed(1)}%` : '--';
        
        const minutes = Math.floor(this.state.elapsedTime / 60);
        const seconds = Math.floor(this.state.elapsedTime % 60);
        document.getElementById('time-value').textContent = 
            `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

        const statusEl = document.getElementById('status-value');
        if (this.isRunning) {
            if (this.state.temperature < 60) {
                statusEl.textContent = '加热中';
            } else if (this.state.temperature < 78.4) {
                statusEl.textContent = '预热完成';
            } else if (this.state.steamFlow > 0.1) {
                statusEl.textContent = '出酒中';
            } else {
                statusEl.textContent = '蒸馏中';
            }
        }
    }

    updateCurveStats() {
        const stats = this.brewery.getCurveStatistics();
        if (stats.totalPoints > 0) {
            document.getElementById('stat-max-conc').textContent = `${stats.maxConcentration.toFixed(1)}%`;
            document.getElementById('stat-avg-eff').textContent = `${(stats.avgFractionationEfficiency * 100).toFixed(1)}%`;
            document.getElementById('stat-points').textContent = stats.totalPoints;
        }
    }

    render() {
        this.renderer.render(this.state, this.heatLevel);
    }

    updateChart() {
        if (!this.isRunning) return;
        this.drawChart();
    }

    drawChart() {
        const ctx = this.chartCtx;
        const width = this.chartCanvas.width;
        const height = this.chartCanvas.height;
        const padding = { top: 20, right: 15, bottom: 25, left: 40 };
        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(0, 0, width, height);
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const y = padding.top + (chartHeight / 4) * i;
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(width - padding.right, y);
            ctx.stroke();
        }
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.font = '10px Arial';
        ctx.textAlign = 'right';
        
        for (let i = 0; i <= 4; i++) {
            const y = padding.top + (chartHeight / 4) * i;
            const value = 100 - i * 25;
            ctx.fillText(`${value}`, padding.left - 5, y + 3);
        }
        
        const chartData = this.brewery.getConcentrationCurve();
        if (chartData.length < 2) return;
        
        const maxTime = Math.max(60, chartData[chartData.length - 1].time);
        
        ctx.strokeStyle = 'rgba(231, 76, 60, 0.2)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        chartData.forEach((point, i) => {
            const x = padding.left + (point.time / maxTime) * chartWidth;
            const y = padding.top + chartHeight - (point.alcoholConcentration / 100) * chartHeight;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
        
        ctx.strokeStyle = '#e74c3c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        chartData.forEach((point, i) => {
            const x = padding.left + (point.time / maxTime) * chartWidth;
            const y = padding.top + chartHeight - (point.alcoholConcentration / 100) * chartHeight;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
        
        ctx.strokeStyle = 'rgba(52, 152, 219, 0.2)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        chartData.forEach((point, i) => {
            const x = padding.left + (point.time / maxTime) * chartWidth;
            const y = padding.top + chartHeight - (point.temperature / 120) * chartHeight;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
        
        ctx.strokeStyle = '#3498db';
        ctx.lineWidth = 2;
        ctx.beginPath();
        chartData.forEach((point, i) => {
            const x = padding.left + (point.time / maxTime) * chartWidth;
            const y = padding.top + chartHeight - (point.temperature / 120) * chartHeight;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
        
        ctx.strokeStyle = 'rgba(46, 204, 113, 0.2)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        chartData.forEach((point, i) => {
            const x = padding.left + (point.time / maxTime) * chartWidth;
            const y = padding.top + chartHeight - (point.fractionationEfficiency * 100 / 100) * chartHeight;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
        
        ctx.strokeStyle = '#2ecc71';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 2]);
        ctx.beginPath();
        chartData.forEach((point, i) => {
            const x = padding.left + (point.time / maxTime) * chartWidth;
            const y = padding.top + chartHeight - (point.fractionationEfficiency * 100 / 100) * chartHeight;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        
        ctx.fillStyle = '#f4d03f';
        ctx.font = '9px Arial';
        ctx.textAlign = 'center';
        
        for (let i = 0; i <= 3; i++) {
            const t = Math.floor((maxTime / 3) * i);
            const x = padding.left + (t / maxTime) * chartWidth;
            ctx.fillText(`${t}s`, x, height - 8);
        }
        
        const lastPoint = chartData[chartData.length - 1];
        const lastX = padding.left + (lastPoint.time / maxTime) * chartWidth;
        
        ctx.save();
        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        ctx.arc(lastX, padding.top + chartHeight - (lastPoint.alcoholConcentration / 100) * chartHeight, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    async loadCraftComparison() {
        try {
            const response = await fetch('/api/craft-comparison');
            const comparison = await response.json();
            
            const container = document.getElementById('craft-comparison');
            
            let html = '<div class="craft-comparison-header">各工艺指标对比</div>';
            html += '<div class="craft-comparison-grid">';
            
            comparison.metrics.concentration.data.forEach((item, i) => {
                const technique = comparison.techniques[i];
                const concData = comparison.metrics.concentration.data[i];
                const yieldData = comparison.metrics.yield.data[i];
                const effData = comparison.metrics.efficiency.data[i];
                
                const maxConc = Math.max(...comparison.metrics.concentration.data.map(d => d.value));
                const maxYield = Math.max(...comparison.metrics.yield.data.map(d => d.value));
                const maxEff = Math.max(...comparison.metrics.efficiency.data.map(d => d.value));
                
                html += `
                    <div class="craft-comparison-item">
                        <div class="craft-comparison-name">${item.name}</div>
                        <div class="craft-comparison-dynasty">${technique.dynasty}</div>
                        <div class="craft-comparison-bars">
                            <div class="comparison-bar">
                                <span>酒精度</span>
                                <div class="bar-track">
                                    <div class="bar-fill bar-conc" style="width: ${(concData.value / maxConc) * 100}%"></div>
                                </div>
                                <span class="bar-value">${concData.value}%</span>
                            </div>
                            <div class="comparison-bar">
                                <span>产量</span>
                                <div class="bar-track">
                                    <div class="bar-fill bar-yield" style="width: ${(yieldData.value / maxYield) * 100}%"></div>
                                </div>
                                <span class="bar-value">${yieldData.value}ml</span>
                            </div>
                            <div class="comparison-bar">
                                <span>效率</span>
                                <div class="bar-track">
                                    <div class="bar-fill bar-eff" style="width: ${(effData.value / maxEff) * 100}%"></div>
                                </div>
                                <span class="bar-value">${effData.value}%</span>
                            </div>
                        </div>
                        <div class="craft-comparison-difficulty">
                            难度: ${'★'.repeat(technique.difficulty)}${'☆'.repeat(5 - technique.difficulty)}
                        </div>
                    </div>
                `;
            });
            
            html += '</div>';
            container.innerHTML = html;
        } catch (error) {
            console.error('加载工艺对比失败:', error);
        }
    }

    async loadHistory() {
        try {
            const response = await fetch('/api/records');
            const records = await response.json();
            
            const historyList = document.getElementById('history-list');
            
            if (records.length === 0) {
                historyList.innerHTML = '<p class="no-history">暂无蒸馏记录</p>';
                return;
            }

            historyList.innerHTML = '';
            
            records.forEach(record => {
                const item = document.createElement('div');
                item.className = `history-item ${record.status}`;
                item.dataset.id = record.id;
                
                const startTime = new Date(record.start_time).toLocaleString('zh-CN');
                const statusText = record.status === 'running' ? '进行中' : '已完成';
                
                item.innerHTML = `
                    <div class="history-material">${record.material_name}</div>
                    <div class="history-info">
                        <span>火力: ${record.heat_level}%</span>
                        <span>${statusText}</span>
                    </div>
                    <div class="history-stats">
                        产量: ${record.total_yield.toFixed(1)}ml | 
                        酒精度: ${record.average_concentration.toFixed(1)}%
                    </div>
                    <div class="history-info" style="margin-top: 5px;">
                        <span style="font-size: 0.75rem;">${startTime}</span>
                    </div>
                `;

                item.addEventListener('click', () => this.showRecordDetail(record.id));
                historyList.appendChild(item);
            });
        } catch (error) {
            console.error('加载历史记录失败:', error);
        }
    }

    async showRecordDetail(recordId) {
        try {
            const [recordRes, curveRes] = await Promise.all([
                fetch(`/api/records/${recordId}`),
                fetch(`/api/records/${recordId}/curve`)
            ]);
            
            const record = await recordRes.json();
            const { curveData } = await curveRes.json();
            
            if (curveData.length > 0) {
                this.brewery.resetCurve();
                curveData.forEach(point => {
                    this.brewery.concentrationCurve.addPoint(point);
                });
                this.drawChart();
                this.updateCurveStats();
            }
            
            const stats = curveData.length > 0 ? this.brewery.getCurveStatistics() : null;
            
            let detailText = `📊 蒸馏记录详情\n\n`;
            detailText += `原料: ${record.material_name}\n`;
            detailText += `火力: ${record.heat_level}%\n`;
            detailText += `开始时间: ${new Date(record.start_time).toLocaleString('zh-CN')}\n`;
            if (record.end_time) {
                detailText += `结束时间: ${new Date(record.end_time).toLocaleString('zh-CN')}\n`;
            }
            detailText += `总产量: ${record.total_yield.toFixed(1)} ml\n`;
            detailText += `平均酒精度: ${record.average_concentration.toFixed(1)}%\n\n`;
            
            if (stats) {
                detailText += `📈 质量监控统计:\n`;
                detailText += `  最高酒精度: ${stats.maxConcentration.toFixed(1)}%\n`;
                detailText += `  最低酒精度: ${stats.minConcentration.toFixed(1)}%\n`;
                detailText += `  最高温度: ${stats.maxTemperature.toFixed(1)}°C\n`;
                detailText += `  均分馏效率: ${(stats.avgFractionationEfficiency * 100).toFixed(1)}%\n`;
                detailText += `  采样点数: ${stats.totalPoints}\n\n`;
            }
            
            detailText += `💡 提示：酒精度曲线已显示在上方质量监控面板中\n\n`;
            
            if (curveData.length > 0) {
                detailText += `📝 过程数据 (共${curveData.length}个采样点):\n`;
                const step = Math.max(1, Math.floor(curveData.length / 10));
                for (let i = 0; i < curveData.length; i += step) {
                    const s = curveData[i];
                    detailText += `  ${s.time}s: ${s.temperature.toFixed(1)}°C, ` +
                                 `${s.alcoholConcentration.toFixed(1)}%, ` +
                                 `${s.currentYield.toFixed(1)}ml\n`;
                }
            }
            
            alert(detailText);
        } catch (error) {
            console.error('加载记录详情失败:', error);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new DistillationApp();
});
