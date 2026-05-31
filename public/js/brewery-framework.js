class AncientBreweryFramework {
    constructor() {
        this.phaseTransition = new PhaseTransition();
        this.fractionalDistillation = new FractionalDistillation();
        this.condensation = new Condensation();
        
        this.concentrationCurve = new ConcentrationCurve();
    }

    updateDistillationState(state, heatLevel, dt) {
        const newState = { ...state };
        
        const tempResult = this.phaseTransition.calculateTemperatureChange(
            newState.temperature,
            heatLevel,
            dt
        );
        newState.temperature = Math.max(25, Math.min(105, newState.temperature + tempResult.dT));
        newState.heatInputRate = tempResult.netPower;

        const phaseResult = this.phaseTransition.calculateVaporization(
            newState.temperature,
            heatLevel,
            newState.liquidConcentration,
            dt
        );

        const fractionResult = this.fractionalDistillation.calculateFractionation(
            phaseResult,
            heatLevel,
            newState.temperature
        );

        newState.steamFlow = fractionResult.totalRate;
        newState.vaporConcentration = fractionResult.vaporConcentration;
        newState.fractionationEfficiency = fractionResult.efficiency;
        newState.waterEntrainment = fractionResult.waterEntrainment;

        if (fractionResult.totalRate > 0) {
            const condensationResult = this.condensation.calculateCondensation(
                fractionResult.totalRate,
                fractionResult.vaporConcentration,
                20
            );

            newState.condensationEfficiency = condensationResult.efficiency;
            
            const distillateVolume = condensationResult.liquidRate * dt;
            const distillateAlcohol = distillateVolume * condensationResult.liquidConcentration;
            
            newState.totalYield += distillateVolume;
            newState.distillateAlcohol += distillateAlcohol;
            
            newState.alcoholConcentration = newState.totalYield > 0 
                ? (newState.distillateAlcohol / newState.totalYield) * 100 
                : 0;
            
            const remainingLiquid = Math.max(0, newState.initialVolume - newState.totalYield);
            if (remainingLiquid > 0) {
                const remainingAlcohol = newState.initialAlcoholMass - newState.distillateAlcohol;
                newState.liquidConcentration = Math.max(0, remainingAlcohol / remainingLiquid);
            }
        } else {
            newState.condensationEfficiency = 0;
        }

        if (newState.elapsedTime % 1 < dt) {
            this.concentrationCurve.addPoint({
                time: Math.floor(newState.elapsedTime),
                temperature: newState.temperature,
                alcoholConcentration: newState.alcoholConcentration,
                currentYield: newState.totalYield,
                steamFlow: newState.steamFlow,
                fractionationEfficiency: newState.fractionationEfficiency,
                condensationEfficiency: newState.condensationEfficiency,
                heatLevel: heatLevel
            });
        }

        return newState;
    }

    createInitialState(material) {
        const initialVolume = 1000;
        const initialAlcohol = material.initial_alcohol;
        const initialAlcoholMass = initialVolume * initialAlcohol;
        
        return {
            temperature: 25,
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
            condensationEfficiency: 0,
            fractionationEfficiency: 0,
            waterEntrainment: 0,
            heatInputRate: 0
        };
    }

    getConcentrationCurve() {
        return this.concentrationCurve.getCurve();
    }

    getCurveStatistics() {
        return this.concentrationCurve.getStatistics();
    }

    resetCurve() {
        this.concentrationCurve.reset();
    }
}

class PhaseTransition {
    constructor() {
        this.WATER_BOILING_POINT = 100;
        this.ETHANOL_BOILING_POINT = 78.4;
        this.SPECIFIC_HEAT_WATER = 4.186;
        this.SPECIFIC_HEAT_ETHANOL = 2.44;
        this.LATENT_HEAT_WATER = 2260;
        this.LATENT_HEAT_ETHANOL = 841;
        this.AMBIENT_TEMP = 25;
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
        
        return {
            yEthanol: pPartialEthanol / pTotal,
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
        const netPower = Math.max(0, power - heatLoss);
        
        const cMix = this.SPECIFIC_HEAT_WATER * 0.9 + this.SPECIFIC_HEAT_ETHANOL * 0.1;
        const dT = (netPower * dt) / (mass * cMix);
        
        return { dT, netPower, power, heatLoss };
    }

    calculateVaporization(temp, heatLevel, liquidConcentration, dt) {
        const raoult = this.calculateRaoultLaw(temp, liquidConcentration);
        
        if (!raoult.boiling && temp < this.ETHANOL_BOILING_POINT - 5) {
            return {
                ethanolRate: 0,
                waterRate: 0,
                totalRate: 0,
                ethanolVaporPressure: 0,
                waterVaporPressure: 0,
                idealEthanolFraction: 0,
                raoult
            };
        }
        
        const maxPower = 5000;
        const power = (heatLevel / 100) * maxPower;
        const heatLoss = 0.1 * (temp - this.AMBIENT_TEMP);
        const availablePower = Math.max(0, power - heatLoss);
        
        const tempFactor = Math.min(1, Math.max(0, (temp - 70) / 30));
        const effectivePower = availablePower * tempFactor;
        
        const ethanolVaporPressure = this.calculateEquilibriumVaporPressure(temp, 'ethanol');
        const waterVaporPressure = this.calculateEquilibriumVaporPressure(temp, 'water');
        const idealEthanolFraction = ethanolVaporPressure / (ethanolVaporPressure + waterVaporPressure * 0.3);
        
        let ethanolRate, waterRate;
        
        if (temp >= this.ETHANOL_BOILING_POINT && temp < this.WATER_BOILING_POINT) {
            const energyForEthanol = effectivePower * idealEthanolFraction;
            const energyForWater = effectivePower * (1 - idealEthanolFraction);
            
            ethanolRate = (energyForEthanol * dt) / (this.LATENT_HEAT_ETHANOL * 1000);
            waterRate = (energyForWater * dt) / (this.LATENT_HEAT_WATER * 1000);
        } else if (temp >= this.WATER_BOILING_POINT) {
            const energyForEthanol = effectivePower * raoult.yEthanol;
            const energyForWater = effectivePower * (1 - raoult.yEthanol);
            
            ethanolRate = (energyForEthanol * dt) / (this.LATENT_HEAT_ETHANOL * 1000);
            waterRate = (energyForWater * dt) / (this.LATENT_HEAT_WATER * 1000);
        } else {
            const evaporationFactor = Math.exp((temp - this.ETHANOL_BOILING_POINT) / 10);
            ethanolRate = effectivePower * dt * evaporationFactor * 0.000001;
            waterRate = 0;
        }
        
        return {
            ethanolRate: ethanolRate * 1000,
            waterRate: waterRate * 1000,
            totalRate: (ethanolRate + waterRate) * 1000,
            ethanolVaporPressure,
            waterVaporPressure,
            idealEthanolFraction,
            effectivePower,
            raoult
        };
    }
}

class FractionalDistillation {
    constructor() {
        this.FIRE_HEAT_LEVELS = {
            slow: { name: '文火', minHeat: 0, maxHeat: 40, efficiency: 0.95 },
            medium: { name: '中火', minHeat: 40, maxHeat: 70, efficiency: 0.85 },
            high: { name: '武火', minHeat: 70, maxHeat: 100, efficiency: 0.70 }
        };
        
        this.LATENT_HEAT_ETHANOL = 841;
        this.LATENT_HEAT_WATER = 2260;
        this.WATER_BOILING_POINT = 100;
        this.ETHANOL_BOILING_POINT = 78.4;
    }

    getFireHeatLevel(heatLevel) {
        if (heatLevel < 40) return this.FIRE_HEAT_LEVELS.slow;
        if (heatLevel < 70) return this.FIRE_HEAT_LEVELS.medium;
        return this.FIRE_HEAT_LEVELS.high;
    }

    calculateFractionationEfficiency(heatLevel, temperature) {
        const fireLevel = this.getFireHeatLevel(heatLevel);
        const baseEfficiency = fireLevel.efficiency;
        
        const tempFactor = temperature < 85 
            ? 1.0 
            : Math.max(0.7, 1 - (temperature - 85) * 0.02);
        
        const heatFactor = 1 - (heatLevel / 100) * 0.3;
        
        return Math.min(0.98, Math.max(0.5, baseEfficiency * tempFactor * heatFactor));
    }

    calculateWaterEntrainment(heatLevel, temperature) {
        const heatFactor = heatLevel / 100;
        const tempFactor = temperature > 85 ? (temperature - 85) / 15 : 0;
        
        return 0.05 + heatFactor * 0.45 + tempFactor * 0.2;
    }

    calculateFractionation(phaseResult, heatLevel, temperature) {
        if (phaseResult.totalRate <= 0) {
            return {
                ethanolRate: 0,
                waterRate: 0,
                totalRate: 0,
                vaporConcentration: 0,
                efficiency: 0,
                waterEntrainment: 0,
                fireLevel: this.getFireHeatLevel(heatLevel).name
            };
        }
        
        const efficiency = this.calculateFractionationEfficiency(heatLevel, temperature);
        const waterEntrainment = this.calculateWaterEntrainment(heatLevel, temperature);
        
        let ethanolRate = phaseResult.ethanolRate * efficiency;
        let waterRate = phaseResult.waterRate;
        
        if (temperature >= this.ETHANOL_BOILING_POINT && temperature < this.WATER_BOILING_POINT) {
            const maxPower = 5000;
            const power = (heatLevel / 100) * maxPower;
            const effectivePower = power * Math.min(1, Math.max(0, (temperature - 70) / 30));
            const additionalWater = (effectivePower * waterEntrainment * 0.0001) / (this.LATENT_HEAT_WATER * 1000);
            waterRate += additionalWater * 1000;
        }
        
        if (temperature >= this.WATER_BOILING_POINT) {
            const heatFactor = heatLevel / 100;
            ethanolRate *= (1 - heatFactor * 0.25);
            waterRate *= (1 + heatFactor * 0.15);
        }
        
        const totalRate = ethanolRate + waterRate;
        const vaporConcentration = totalRate > 0 ? ethanolRate / totalRate : 0;
        
        return {
            ethanolRate,
            waterRate,
            totalRate,
            vaporConcentration,
            efficiency,
            waterEntrainment,
            fireLevel: this.getFireHeatLevel(heatLevel).name
        };
    }
}

class Condensation {
    constructor() {
        this.CONDENSER_TEMP = 20;
    }

    calculateCondensation(vaporRate, vaporConcentration, condenserTemp) {
        const tempEfficiency = Math.max(0.5, 1 - (condenserTemp - this.CONDENSER_TEMP) / 80);
        
        const concentrationBoost = 1 + vaporConcentration * 0.3;
        
        const ethanolCondensation = 1.0;
        const waterCondensation = 0.7 + 0.3 * vaporConcentration;
        
        const componentEfficiency = vaporConcentration * ethanolCondensation + 
                                    (1 - vaporConcentration) * waterCondensation;
        
        const efficiency = Math.min(1.0, Math.max(0.3, tempEfficiency * concentrationBoost * componentEfficiency));
        
        const alcoholEnrichment = 0.92 + efficiency * 0.08;
        const liquidConcentration = Math.min(0.95, vaporConcentration * alcoholEnrichment);
        
        return {
            liquidRate: vaporRate * efficiency,
            liquidConcentration,
            efficiency,
            tempEfficiency,
            concentrationBoost
        };
    }
}

class ConcentrationCurve {
    constructor() {
        this.points = [];
        this.maxPoints = 600;
    }

    addPoint(point) {
        if (this.points.length >= this.maxPoints) {
            this.points.shift();
        }
        this.points.push(point);
    }

    getCurve() {
        return [...this.points];
    }

    getStatistics() {
        if (this.points.length === 0) {
            return {
                maxConcentration: 0,
                minConcentration: 0,
                avgConcentration: 0,
                maxTemperature: 0,
                totalPoints: 0,
                fireLevelDistribution: {}
            };
        }
        
        const concentrations = this.points.map(p => p.alcoholConcentration);
        const temperatures = this.points.map(p => p.temperature);
        
        const fireLevelDistribution = {};
        this.points.forEach(p => {
            const level = p.heatLevel < 40 ? '文火' : p.heatLevel < 70 ? '中火' : '武火';
            fireLevelDistribution[level] = (fireLevelDistribution[level] || 0) + 1;
        });
        
        return {
            maxConcentration: Math.max(...concentrations),
            minConcentration: Math.min(...concentrations.filter(c => c > 0)),
            avgConcentration: concentrations.reduce((a, b) => a + b, 0) / concentrations.length,
            maxTemperature: Math.max(...temperatures),
            avgFractionationEfficiency: this.points.reduce((a, b) => a + (b.fractionationEfficiency || 0), 0) / this.points.length,
            avgCondensationEfficiency: this.points.reduce((a, b) => a + (b.condensationEfficiency || 0), 0) / this.points.length,
            totalPoints: this.points.length,
            fireLevelDistribution,
            startTime: this.points[0]?.time || 0,
            endTime: this.points[this.points.length - 1]?.time || 0
        };
    }

    getAlcoholCurve() {
        return this.points.map(p => ({
            time: p.time,
            value: p.alcoholConcentration
        }));
    }

    getTemperatureCurve() {
        return this.points.map(p => ({
            time: p.time,
            value: p.temperature
        }));
    }

    getYieldCurve() {
        return this.points.map(p => ({
            time: p.time,
            value: p.currentYield
        }));
    }

    toJSON() {
        return {
            points: this.points,
            statistics: this.getStatistics()
        };
    }

    fromJSON(data) {
        this.points = data.points || [];
    }

    reset() {
        this.points = [];
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        AncientBreweryFramework,
        PhaseTransition,
        FractionalDistillation,
        Condensation,
        ConcentrationCurve
    };
}
