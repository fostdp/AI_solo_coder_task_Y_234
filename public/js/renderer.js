class DistillationRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = canvas.width;
        this.height = canvas.height;
        
        this.steamParticles = [];
        this.drops = [];
        this.flames = [];
        this.bubbles = [];
        this.smokeParticles = [];
        
        this.potX = 180;
        this.potY = 380;
        this.potWidth = 200;
        this.potHeight = 180;
        
        this.condenserX = 480;
        this.condenserY = 150;
        this.condenserWidth = 120;
        this.condenserHeight = 80;
        
        this.collectorX = 480;
        this.collectorY = 420;
        this.collectorWidth = 100;
        this.collectorHeight = 120;
        
        this.frameCount = 0;
    }

    clear() {
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
        gradient.addColorStop(0, '#1a0f0a');
        gradient.addColorStop(0.5, '#231510');
        gradient.addColorStop(1, '#2c1810');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        this.drawWoodGrain();
        this.drawAmbientLight();
    }

    drawWoodGrain() {
        this.ctx.save();
        this.ctx.globalAlpha = 0.08;
        for (let i = 0; i < 15; i++) {
            this.ctx.strokeStyle = `rgba(139, 69, 19, ${0.3 + Math.random() * 0.3})`;
            this.ctx.lineWidth = 1 + Math.random() * 2;
            this.ctx.beginPath();
            const y = Math.random() * this.height;
            this.ctx.moveTo(0, y);
            for (let x = 0; x < this.width; x += 40) {
                this.ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 8);
            }
            this.ctx.stroke();
        }
        this.ctx.restore();
    }

    drawAmbientLight() {
        if (!this.flames.length) return;
        const heatLevel = this.flames.length / 8;
        this.ctx.save();
        this.ctx.globalAlpha = 0.04 * heatLevel;
        const glow = this.ctx.createRadialGradient(
            this.potX, this.potY + this.potHeight, 0,
            this.potX, this.potY + this.potHeight, 300
        );
        glow.addColorStop(0, 'rgba(255, 150, 50, 1)');
        glow.addColorStop(1, 'rgba(255, 100, 0, 0)');
        this.ctx.fillStyle = glow;
        this.ctx.fillRect(0, 0, this.width, this.height);
        this.ctx.restore();
    }

    roundRect(ctx, x, y, w, h, r) {
        r = Math.max(0, Math.min(r, Math.min(w, h) / 2));
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    drawPot(state, heatLevel) {
        const ctx = this.ctx;
        const x = this.potX;
        const y = this.potY;
        const w = this.potWidth;
        const h = this.potHeight;
        
        ctx.save();
        
        this.drawPotBody(ctx, x, y, w, h);
        this.drawPotLiquid(ctx, x, y, w, h, state);
        this.drawPotNeck(ctx, x, y);
        this.drawPotLid(ctx, x, y);
        
        if (state.temperature > 50) {
            this.drawBubbles(y + h - 20, state);
        }
        
        this.drawFlames(heatLevel);
        this.drawSmoke(heatLevel);
        
        ctx.restore();
    }

    drawPotBody(ctx, x, y, w, h) {
        const potGradient = ctx.createLinearGradient(x - w/2, y, x + w/2, y);
        potGradient.addColorStop(0, '#3a2718');
        potGradient.addColorStop(0.15, '#5a3a22');
        potGradient.addColorStop(0.4, '#6b4423');
        potGradient.addColorStop(0.6, '#6b4423');
        potGradient.addColorStop(0.85, '#5a3a22');
        potGradient.addColorStop(1, '#3a2718');
        
        ctx.fillStyle = potGradient;
        ctx.beginPath();
        ctx.moveTo(x - w/2, y);
        ctx.quadraticCurveTo(x - w/2 - 20, y + h/2, x - w/2 + 10, y + h);
        ctx.lineTo(x + w/2 - 10, y + h);
        ctx.quadraticCurveTo(x + w/2 + 20, y + h/2, x + w/2, y);
        ctx.closePath();
        ctx.fill();
        
        ctx.strokeStyle = '#8b5a2b';
        ctx.lineWidth = 4;
        ctx.stroke();
        
        ctx.strokeStyle = 'rgba(180, 140, 80, 0.3)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 4; i++) {
            const bandY = y + 15 + i * (h / 4);
            ctx.beginPath();
            const bandW = w/2 - 5 - (i < 2 ? 0 : 5);
            ctx.moveTo(x - bandW, bandY);
            ctx.quadraticCurveTo(x, bandY - 3, x + bandW, bandY);
            ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(200, 160, 100, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - w/2 + 3, y + h - 8);
        ctx.lineTo(x + w/2 - 3, y + h - 8);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - w/2 + 3, y + h - 15);
        ctx.lineTo(x + w/2 - 3, y + h - 15);
        ctx.stroke();
    }

    drawPotLiquid(ctx, x, y, w, h, state) {
        const liquidLevel = y + h - 30 - (state.initialVolume > 0 ? 
            (state.totalYield / state.initialVolume) * (h - 60) : 0);
        
        if (liquidLevel >= y + 10) return;
        
        const tempFactor = Math.min(1, (state.temperature - 25) / 80);
        const concFactor = state.alcoholConcentration / 80;
        const liquidGradient = ctx.createLinearGradient(x - w/2 + 20, liquidLevel, x - w/2 + 20, y + h - 10);
        
        const r = Math.floor(160 + tempFactor * 40 - concFactor * 30);
        const g = Math.floor(80 - tempFactor * 20 + concFactor * 10);
        const b = Math.floor(30 - tempFactor * 10 + concFactor * 20);
        
        liquidGradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.85)`);
        liquidGradient.addColorStop(1, `rgba(${Math.floor(r*0.7)}, ${Math.floor(g*0.7)}, ${Math.floor(b*0.7)}, 0.95)`);
        
        ctx.fillStyle = liquidGradient;
        ctx.beginPath();
        ctx.ellipse(x, liquidLevel, w/2 - 15, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.beginPath();
        ctx.moveTo(x - w/2 + 15, liquidLevel);
        ctx.lineTo(x - w/2 + 15, y + h - 10);
        ctx.quadraticCurveTo(x, y + h + 5, x + w/2 - 15, y + h - 10);
        ctx.lineTo(x + w/2 - 15, liquidLevel);
        ctx.fill();
        
        ctx.save();
        ctx.globalAlpha = 0.3;
        const shimmer = Math.sin(this.frameCount * 0.05) * 3;
        ctx.strokeStyle = 'rgba(255, 220, 150, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(x + shimmer, liquidLevel + 2, w/2 - 20, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    drawPotNeck(ctx, x, y) {
        const neckGradient = ctx.createLinearGradient(x - 30, y - 60, x + 30, y);
        neckGradient.addColorStop(0, '#4a3728');
        neckGradient.addColorStop(0.5, '#5a4738');
        neckGradient.addColorStop(1, '#4a3728');
        ctx.fillStyle = neckGradient;
        ctx.beginPath();
        ctx.moveTo(x - 55, y + 5);
        ctx.quadraticCurveTo(x - 50, y - 25, x - 28, y - 45);
        ctx.lineTo(x + 28, y - 45);
        ctx.quadraticCurveTo(x + 50, y - 25, x + 55, y + 5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#8b5a2b';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#5a4738';
        ctx.beginPath();
        ctx.ellipse(x, y - 45, 28, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }

    drawPotLid(ctx, x, y) {
        const lidY = y - 55;
        
        ctx.fillStyle = '#4a3525';
        ctx.beginPath();
        ctx.ellipse(x, lidY, 35, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8b5a2b';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#5a4030';
        ctx.beginPath();
        ctx.moveTo(x - 30, lidY);
        ctx.quadraticCurveTo(x - 32, lidY - 18, x, lidY - 22);
        ctx.quadraticCurveTo(x + 32, lidY - 18, x + 30, lidY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#6b4a30';
        ctx.beginPath();
        ctx.arc(x, lidY - 22, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8b5a2b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }

    drawBubbles(liquidLevel, state) {
        const ctx = this.ctx;
        const x = this.potX;
        const w = this.potWidth;
        const y = this.potY;
        const h = this.potHeight;
        
        const bubbleCount = Math.floor((state.temperature - 50) / 10 * 5);
        
        while (this.bubbles.length < bubbleCount) {
            this.bubbles.push({
                x: x - w/2 + 30 + Math.random() * (w - 60),
                y: y + h - 20,
                radius: 1.5 + Math.random() * 4,
                speed: 0.5 + Math.random() * 2.5,
                alpha: 0.2 + Math.random() * 0.4,
                wobble: Math.random() * Math.PI * 2
            });
        }
        
        while (this.bubbles.length > bubbleCount) {
            this.bubbles.pop();
        }
        
        for (let i = this.bubbles.length - 1; i >= 0; i--) {
            const bubble = this.bubbles[i];
            bubble.y -= bubble.speed;
            bubble.wobble += 0.1;
            bubble.x += Math.sin(bubble.wobble) * 0.8;
            
            if (bubble.y < liquidLevel) {
                bubble.y = y + h - 20;
                bubble.x = x - w/2 + 30 + Math.random() * (w - 60);
                bubble.alpha = 0.2 + Math.random() * 0.4;
            }
            
            ctx.save();
            ctx.globalAlpha = bubble.alpha;
            const gradient = ctx.createRadialGradient(
                bubble.x - bubble.radius * 0.3, bubble.y - bubble.radius * 0.3, 0,
                bubble.x, bubble.y, bubble.radius
            );
            gradient.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
            gradient.addColorStop(0.7, 'rgba(255, 230, 200, 0.2)');
            gradient.addColorStop(1, 'rgba(255, 200, 150, 0)');
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(bubble.x, bubble.y, bubble.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    drawFlames(heatLevel) {
        const ctx = this.ctx;
        const x = this.potX;
        const y = this.potY + this.potHeight + 15;
        
        const flameIntensity = heatLevel / 100;
        if (flameIntensity < 0.05) return;

        ctx.save();
        ctx.fillStyle = 'rgba(60, 30, 10, 0.8)';
        ctx.beginPath();
        ctx.ellipse(x, y + 15, 70, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const targetFlames = Math.floor(flameIntensity * 12) + 2;
        while (this.flames.length < targetFlames) {
            this.flames.push({
                x: x - 50 + Math.random() * 100,
                y: y + 10,
                height: 15 + Math.random() * 35 * flameIntensity,
                width: 8 + Math.random() * 12,
                life: 1,
                decay: 0.015 + Math.random() * 0.025,
                hue: 25 + Math.random() * 25,
                sway: (Math.random() - 0.5) * 2
            });
        }
        
        for (let i = this.flames.length - 1; i >= 0; i--) {
            const flame = this.flames[i];
            flame.life -= flame.decay;
            flame.height *= 0.995;
            flame.x += flame.sway * 0.3;
            flame.sway += (Math.random() - 0.5) * 0.5;
            
            if (flame.life <= 0 || i >= targetFlames) {
                this.flames.splice(i, 1);
                continue;
            }
            
            ctx.save();
            ctx.globalAlpha = flame.life * 0.85;
            
            const gradient = ctx.createRadialGradient(
                flame.x, flame.y, 0,
                flame.x, flame.y - flame.height * 0.6, flame.width * 0.8
            );
            gradient.addColorStop(0, `hsla(${flame.hue + 10}, 100%, 85%, 1)`);
            gradient.addColorStop(0.25, `hsla(${flame.hue}, 100%, 65%, 0.9)`);
            gradient.addColorStop(0.6, `hsla(${flame.hue - 15}, 100%, 45%, 0.6)`);
            gradient.addColorStop(1, `hsla(${flame.hue - 25}, 100%, 25%, 0)`);
            
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.moveTo(flame.x - flame.width/2, flame.y);
            ctx.quadraticCurveTo(
                flame.x + flame.sway, flame.y - flame.height * 0.7,
                flame.x, flame.y - flame.height
            );
            ctx.quadraticCurveTo(
                flame.x + flame.sway, flame.y - flame.height * 0.5,
                flame.x + flame.width/2, flame.y
            );
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
        
        ctx.save();
        ctx.globalAlpha = 0.4 * flameIntensity;
        const glowGradient = ctx.createRadialGradient(x, y, 0, x, y, 120 * flameIntensity);
        glowGradient.addColorStop(0, 'rgba(255, 150, 50, 0.5)');
        glowGradient.addColorStop(0.5, 'rgba(255, 100, 0, 0.15)');
        glowGradient.addColorStop(1, 'rgba(255, 80, 0, 0)');
        ctx.fillStyle = glowGradient;
        ctx.beginPath();
        ctx.arc(x, y, 120 * flameIntensity, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    drawSmoke(heatLevel) {
        const ctx = this.ctx;
        const x = this.potX;
        const y = this.potY - 70;
        
        const intensity = heatLevel / 100;
        if (intensity < 0.3) return;
        
        if (Math.random() < intensity * 0.3) {
            this.smokeParticles.push({
                x: x + (Math.random() - 0.5) * 20,
                y: y,
                vx: (Math.random() - 0.5) * 0.5,
                vy: -0.3 - Math.random() * 0.5,
                radius: 3 + Math.random() * 5,
                alpha: 0.15 + Math.random() * 0.1,
                life: 1
            });
        }
        
        for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
            const p = this.smokeParticles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.radius += 0.15;
            p.life -= 0.01;
            p.alpha *= 0.99;
            
            if (p.life <= 0 || p.alpha < 0.02) {
                this.smokeParticles.splice(i, 1);
                continue;
            }
            
            ctx.save();
            ctx.globalAlpha = p.alpha;
            const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
            gradient.addColorStop(0, 'rgba(180, 170, 160, 0.3)');
            gradient.addColorStop(1, 'rgba(150, 140, 130, 0)');
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    drawSteamPipe() {
        const ctx = this.ctx;
        const startX = this.potX;
        const startY = this.potY - 55;
        const endX = this.condenserX - this.condenserWidth/2;
        const endY = this.condenserY + this.condenserHeight/2;
        
        ctx.save();

        ctx.strokeStyle = '#3a2a1a';
        ctx.lineWidth = 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(
            (startX + endX) / 2,
            (startY + endY) / 2 - 35,
            endX, endY
        );
        ctx.stroke();
        
        ctx.strokeStyle = '#5a4738';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(
            (startX + endX) / 2,
            (startY + endY) / 2 - 35,
            endX, endY
        );
        ctx.stroke();
        
        ctx.strokeStyle = '#7a6355';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(
            (startX + endX) / 2 - 2,
            (startY + endY) / 2 - 37,
            endX, endY
        );
        ctx.stroke();

        for (let i = 0; i < 3; i++) {
            const t = (i + 1) / 4;
            const px = startX + (endX - startX) * t;
            const py = startY + (endY - startY) * t - 35 * Math.sin(t * Math.PI);
            
            ctx.strokeStyle = '#6b5340';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(px, py, 8, 0, Math.PI * 2);
            ctx.stroke();
        }
        
        ctx.restore();
    }

    drawSteam(state) {
        const ctx = this.ctx;
        const startX = this.potX;
        const startY = this.potY - 55;
        const endX = this.condenserX - this.condenserWidth/2;
        const endY = this.condenserY + this.condenserHeight/2;
        
        if (state.steamFlow > 0.1) {
            const targetParticles = Math.min(60, Math.floor(state.steamFlow * 120));
            
            while (this.steamParticles.length < targetParticles) {
                const t = Math.random();
                const px = startX + (endX - startX) * t;
                const py = startY + (endY - startY) * t - 35 * Math.sin(t * Math.PI);
                
                this.steamParticles.push({
                    x: px + (Math.random() - 0.5) * 8,
                    y: py + (Math.random() - 0.5) * 8,
                    vx: (Math.random() - 0.5) * 0.3,
                    vy: -0.3 - Math.random() * 0.4,
                    radius: 2 + Math.random() * 4,
                    alpha: 0.25 + Math.random() * 0.3,
                    t: t,
                    speed: 0.004 + Math.random() * 0.008
                });
            }
        }
        
        for (let i = this.steamParticles.length - 1; i >= 0; i--) {
            const p = this.steamParticles[i];
            p.t += p.speed;
            p.x += p.vx + Math.sin(this.frameCount * 0.03 + i) * 0.2;
            p.y += p.vy;
            p.alpha *= 0.993;
            
            if (p.t >= 1 || p.alpha < 0.05) {
                this.steamParticles.splice(i, 1);
                continue;
            }
            
            const tempFactor = Math.min(1, state.temperature / 100);
            
            ctx.save();
            ctx.globalAlpha = p.alpha * 0.7;
            const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
            gradient.addColorStop(0, `rgba(220, 230, 255, 0.6)`);
            gradient.addColorStop(0.5, `rgba(200, 210, 240, 0.3)`);
            gradient.addColorStop(1, `rgba(180, 200, 230, 0)`);
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    drawCondenser(state) {
        const ctx = this.ctx;
        const x = this.condenserX;
        const y = this.condenserY;
        const w = this.condenserWidth;
        const h = this.condenserHeight;
        
        ctx.save();

        ctx.fillStyle = '#3a3a3a';
        ctx.beginPath();
        ctx.moveTo(x - w/2 - 5, y - 5);
        ctx.lineTo(x + w/2 + 5, y - 5);
        ctx.lineTo(x + w/2 + 5, y + h + 5);
        ctx.lineTo(x - w/2 - 5, y + h + 5);
        ctx.closePath();
        ctx.fill();
        
        const condenserGradient = ctx.createLinearGradient(x - w/2, y, x + w/2, y + h);
        condenserGradient.addColorStop(0, '#9a9a9a');
        condenserGradient.addColorStop(0.2, '#c0c0c0');
        condenserGradient.addColorStop(0.5, '#b0b0b0');
        condenserGradient.addColorStop(0.8, '#a0a0a0');
        condenserGradient.addColorStop(1, '#8a8a8a');
        
        ctx.fillStyle = condenserGradient;
        this.roundRect(ctx, x - w/2, y, w, h, 8);
        ctx.fill();
        ctx.strokeStyle = '#5a5a5a';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        ctx.strokeStyle = 'rgba(160, 160, 160, 0.6)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
            const cx = x - w/2 + 15 + i * 22;
            ctx.beginPath();
            ctx.moveTo(cx, y + 5);
            ctx.lineTo(cx, y + h - 5);
            ctx.stroke();
        }
        
        const pipeH = 10;
        ctx.fillStyle = '#7a7a7a';
        ctx.beginPath();
        ctx.ellipse(x - w/2 - 3, y + h/2, pipeH/2, pipeH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5a5a5a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        
        ctx.fillStyle = '#7a7a7a';
        ctx.beginPath();
        ctx.ellipse(x + w/2 + 3, y + h/2, pipeH/2, pipeH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        
        if (state.condensationEfficiency > 0) {
            ctx.save();
            ctx.globalAlpha = 0.15 + state.condensationEfficiency * 0.2;
            const coldGlow = ctx.createRadialGradient(x, y, 0, x, y, w * 0.8);
            coldGlow.addColorStop(0, 'rgba(100, 200, 255, 0.4)');
            coldGlow.addColorStop(0.5, 'rgba(80, 160, 220, 0.15)');
            coldGlow.addColorStop(1, 'rgba(60, 120, 200, 0)');
            ctx.fillStyle = coldGlow;
            ctx.beginPath();
            ctx.arc(x, y, w * 0.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            
            ctx.save();
            ctx.globalAlpha = 0.3;
            ctx.strokeStyle = 'rgba(100, 200, 255, 0.4)';
            ctx.lineWidth = 1;
            for (let i = 0; i < 3; i++) {
                const fy = y + h * 0.2 + i * h * 0.3;
                const fw = 15 + Math.random() * 10;
                ctx.beginPath();
                ctx.moveTo(x - fw, fy);
                ctx.quadraticCurveTo(x, fy - 3, x + fw, fy);
                ctx.stroke();
            }
            ctx.restore();
        }
        
        const downPipeX = x;
        const downPipeY = y + h;
        ctx.strokeStyle = '#6a6a6a';
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(downPipeX, downPipeY);
        ctx.lineTo(downPipeX, this.collectorY - 10);
        ctx.stroke();
        
        ctx.strokeStyle = '#a0a0a0';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(downPipeX, downPipeY);
        ctx.lineTo(downPipeX, this.collectorY - 10);
        ctx.stroke();

        ctx.strokeStyle = '#b0b0b0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(downPipeX - 2, downPipeY + 5);
        ctx.lineTo(downPipeX - 2, this.collectorY - 15);
        ctx.stroke();
        
        ctx.restore();
    }

    drawDrops(state) {
        const ctx = this.ctx;
        const dropX = this.condenserX;
        const startY = this.collectorY - 10;
        const endY = this.collectorY + 20;
        
        if (state.steamFlow > 0.1 && state.temperature > 75) {
            const dropRate = Math.min(0.8, state.steamFlow * 0.4);
            if (Math.random() < dropRate) {
                this.drops.push({
                    x: dropX + (Math.random() - 0.5) * 4,
                    y: startY,
                    speed: 1.5 + Math.random() * 2,
                    radius: 2 + Math.random() * 2.5,
                    alpha: 0.9,
                    trail: []
                });
            }
        }
        
        for (let i = this.drops.length - 1; i >= 0; i--) {
            const drop = this.drops[i];
            drop.trail.push({ x: drop.x, y: drop.y, alpha: drop.alpha * 0.5 });
            if (drop.trail.length > 4) drop.trail.shift();
            
            drop.y += drop.speed;
            drop.speed += 0.15;
            drop.alpha *= 0.98;
            
            if (drop.y >= endY) {
                this.drops.splice(i, 1);
                continue;
            }
            
            ctx.save();
            for (const t of drop.trail) {
                ctx.globalAlpha = t.alpha * 0.3;
                ctx.fillStyle = 'rgba(200, 230, 255, 0.3)';
                ctx.beginPath();
                ctx.arc(t.x, t.y, drop.radius * 0.5, 0, Math.PI * 2);
                ctx.fill();
            }
            
            ctx.globalAlpha = drop.alpha;
            const gradient = ctx.createRadialGradient(
                drop.x - drop.radius * 0.2, drop.y - drop.radius * 0.2, 0,
                drop.x, drop.y, drop.radius
            );
            gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
            gradient.addColorStop(0.4, 'rgba(210, 235, 255, 0.7)');
            gradient.addColorStop(1, 'rgba(160, 210, 255, 0.2)');
            
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.ellipse(drop.x, drop.y, drop.radius * 0.65, drop.radius, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    drawCollector(state) {
        const ctx = this.ctx;
        const x = this.collectorX;
        const y = this.collectorY;
        const w = this.collectorWidth;
        const h = this.collectorHeight;
        
        ctx.save();

        ctx.fillStyle = 'rgba(220, 240, 255, 0.08)';
        ctx.strokeStyle = 'rgba(220, 240, 255, 0.5)';
        ctx.lineWidth = 2.5;
        
        ctx.beginPath();
        ctx.moveTo(x - w/2, y);
        ctx.lineTo(x - w/2 + 10, y + h);
        ctx.lineTo(x + w/2 - 10, y + h);
        ctx.lineTo(x + w/2, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(220, 240, 255, 0.15)';
        ctx.beginPath();
        ctx.ellipse(x, y, w/2, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 240, 255, 0.4)';
        ctx.stroke();
        
        const fillHeight = Math.min(h - 20, (state.totalYield / 500) * (h - 40));
        
        if (fillHeight > 0) {
            const concFactor = Math.min(1, state.alcoholConcentration / 80);
            const liquidGradient = ctx.createLinearGradient(x - w/2, y + h - fillHeight, x + w/2, y + h);
            
            const r = Math.floor(255 - concFactor * 80);
            const g = Math.floor(255 - concFactor * 120);
            const b = Math.floor(220 - concFactor * 60);
            
            liquidGradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.6)`);
            liquidGradient.addColorStop(1, `rgba(${Math.floor(r*0.85)}, ${Math.floor(g*0.85)}, ${Math.floor(b*0.85)}, 0.8)`);
            
            ctx.fillStyle = liquidGradient;
            ctx.beginPath();
            ctx.moveTo(x - w/2 + 5, y + h - fillHeight);
            ctx.lineTo(x - w/2 + 12, y + h - 5);
            ctx.lineTo(x + w/2 - 12, y + h - 5);
            ctx.lineTo(x + w/2 - 5, y + h - fillHeight);
            ctx.closePath();
            ctx.fill();
            
            ctx.save();
            ctx.globalAlpha = 0.4;
            const shimmer = Math.sin(this.frameCount * 0.04) * 2;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x - w/2 + 8, y + h - fillHeight + 2 + shimmer);
            ctx.quadraticCurveTo(x, y + h - fillHeight - 1 + shimmer, x + w/2 - 8, y + h - fillHeight + 2 + shimmer);
            ctx.stroke();
            ctx.restore();
        }
        
        ctx.fillStyle = 'rgba(220, 240, 255, 0.2)';
        ctx.beginPath();
        ctx.ellipse(x, y, w/2, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 240, 255, 0.5)';
        ctx.stroke();
        
        ctx.restore();
    }

    drawLabels(state) {
        const ctx = this.ctx;
        ctx.save();
        
        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = 4;
        
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#f4d03f';
        ctx.textAlign = 'center';
        ctx.fillText('蒸馏锅', this.potX, this.potY + this.potHeight + 55);
        
        ctx.font = '12px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#d4a030';
        ctx.fillText(`${state.temperature.toFixed(1)}°C`, this.potX, this.potY + this.potHeight + 73);
        
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#a0c0d0';
        ctx.fillText('冷凝管', this.condenserX, this.condenserY - 18);
        
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#f4d03f';
        ctx.fillText('接酒器', this.collectorX, this.collectorY + this.collectorHeight + 28);
        
        ctx.font = '12px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#d4a030';
        ctx.fillText(`${state.totalYield.toFixed(1)} ml`, this.collectorX, this.collectorY + this.collectorHeight + 46);
        ctx.fillText(`${state.alcoholConcentration.toFixed(1)}%`, this.collectorX, this.collectorY + this.collectorHeight + 64);
        
        ctx.restore();
    }

    drawThermometer(state) {
        const ctx = this.ctx;
        const x = 65;
        const y = 120;
        const w = 26;
        const h = 200;
        
        ctx.save();

        ctx.fillStyle = 'rgba(40, 25, 15, 0.8)';
        this.roundRect(ctx, x - w/2 - 6, y - 15, w + 12, h + 40, 8);
        ctx.fill();
        ctx.strokeStyle = '#5a3a20';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(x - w/2, y, w, h);
        ctx.strokeStyle = '#6b4520';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - w/2, y, w, h);
        
        const tempRange = state.temperature;
        const fillHeight = (tempRange / 120) * (h - 20);
        
        const tempGradient = ctx.createLinearGradient(x, y + h - fillHeight - 10, x, y + h - 10);
        if (tempRange < 60) {
            tempGradient.addColorStop(0, '#3498db');
            tempGradient.addColorStop(1, '#2980b9');
        } else if (tempRange < 85) {
            tempGradient.addColorStop(0, '#f39c12');
            tempGradient.addColorStop(1, '#e67e22');
        } else {
            tempGradient.addColorStop(0, '#e74c3c');
            tempGradient.addColorStop(1, '#c0392b');
        }
        
        ctx.fillStyle = tempGradient;
        ctx.fillRect(x - w/2 + 4, y + h - fillHeight - 10, w - 8, fillHeight);
        
        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        ctx.arc(x, y + h - 5, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6b4520';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        ctx.fillStyle = '#c0a080';
        ctx.font = '9px "Microsoft YaHei"';
        ctx.textAlign = 'right';
        for (let i = 0; i <= 5; i++) {
            const markY = y + 15 + i * ((h - 30) / 5);
            const temp = 120 - i * 24;
            ctx.beginPath();
            ctx.moveTo(x - w/2, markY);
            ctx.lineTo(x - w/2 - 5, markY);
            ctx.strokeStyle = '#8b6540';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillText(`${temp}°`, x - w/2 - 8, markY + 3);
        }

        if (tempRange > 78) {
            const ethanolY = y + 15 + ((120 - 78.4) / 120) * (h - 30);
            ctx.strokeStyle = 'rgba(255, 200, 50, 0.6)';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(x - w/2 - 3, ethanolY);
            ctx.lineTo(x + w/2 + 3, ethanolY);
            ctx.stroke();
            ctx.setLineDash([]);
            
            ctx.fillStyle = 'rgba(255, 200, 50, 0.8)';
            ctx.font = '7px "Microsoft YaHei"';
            ctx.textAlign = 'left';
            ctx.fillText('78.4°', x + w/2 + 5, ethanolY + 3);
        }
        
        ctx.fillStyle = '#d4a030';
        ctx.font = 'bold 11px "Microsoft YaHei"';
        ctx.textAlign = 'center';
        ctx.fillText('温度计', x, y - 8);
        
        ctx.restore();
    }

    render(state, heatLevel) {
        this.frameCount++;
        this.clear();
        this.drawThermometer(state);
        this.drawPot(state, heatLevel);
        this.drawSteamPipe();
        this.drawSteam(state);
        this.drawCondenser(state);
        this.drawDrops(state);
        this.drawCollector(state);
        this.drawLabels(state);
    }

    reset() {
        this.steamParticles = [];
        this.drops = [];
        this.flames = [];
        this.bubbles = [];
        this.smokeParticles = [];
        this.frameCount = 0;
    }
}
