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

    updateDistillationState(state, heatLevel, dt) {
        const newState = { ...state };
        
        const dT = this.calculateTemperatureChange(newState.temperature, heatLevel, dt);
        newState.temperature = Math.max(this.AMBIENT_TEMP, newState.temperature + dT);
        
        if (newState.temperature > 105) {
            newState.temperature = 105;
        }
        
        const vaporization = this.calculateVaporizationRate(
            newState.temperature,
            heatLevel,
            newState.liquidConcentration,
            dt
        );
        
        newState.steamFlow = vaporization.totalRate;
        newState.vaporConcentration = vaporization.vaporConcentration;
        
        if (vaporization.totalRate > 0) {
            const condensation = this.calculateCondensation(
                vaporization.totalRate,
                vaporization.vaporConcentration,
                this.CONDENSER_TEMP
            );
            
            const distillateVolume = condensation.liquidRate * dt;
            const distillateAlcohol = distillateVolume * condensation.liquidConcentration;
            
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
            
            newState.condensationEfficiency = condensation.condensationEfficiency;
        } else {
            newState.condensationEfficiency = 0;
        }
        
        return newState;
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
