// Main game loop, rendering, round/match flow.

const ROUND_TIME = 60; // seconds per round
const ROUNDS_TO_WIN = 2; // BO3

class Game {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.state = 'menu'; // menu | playing | roundEnd | matchEnd
        this.lastTime = 0;
        this.bannerTimer = 0;

        this.p1Wins = 0;
        this.p2Wins = 0;
        this.roundNum = 1;
        this.roundClock = ROUND_TIME;

        this.p1 = null;
        this.p2 = null;
        this.bot = null;

        this.particles = [];

        // HUD elements
        this.hud = {
            p1hp: document.getElementById('p1-hp'),
            p1st: document.getElementById('p1-st'),
            p1ult: document.getElementById('p1-ult'),
            p2hp: document.getElementById('p2-hp'),
            p2st: document.getElementById('p2-st'),
            p2ult: document.getElementById('p2-ult'),
            p1rounds: document.getElementById('p1-rounds'),
            p2rounds: document.getElementById('p2-rounds'),
            roundLabel: document.getElementById('round-label'),
            roundTimer: document.getElementById('round-timer'),
            banner: document.getElementById('round-banner'),
        };

        this._renderRoundPips();
    }

    returnToMenu() {
        this.state = 'menu';
        this.p1 = null;
        this.p2 = null;
        this.bot = null;
        this.particles = [];
        this.hud.banner.classList.add('hidden');
    }

    startMatch() {
        this.p1Wins = 0;
        this.p2Wins = 0;
        this.roundNum = 1;
        this._renderRoundPips();
        this._startRound();
    }

    _startRound() {
        this.p1 = new Player({
            x: 240, color: '#3b82f6', facing: 1, name: 'You',
            palette: {
                skin: '#f1c27d', gi: '#1d4ed8', giDark: '#1e3a8a',
                pants: '#0f1f4d', trim: '#fbbf24', hair: '#1f2937',
                accent: '#60a5fa',
            },
        });
        this.p2 = new Player({
            x: 784, color: '#dc2626', facing: -1, name: 'Bot',
            palette: {
                skin: '#e0ac69', gi: '#b91c1c', giDark: '#7f1d1d',
                pants: '#3f0a0a', trim: '#fbbf24', hair: '#0a0a0a',
                accent: '#f87171',
            },
        });
        this.bot = new BotController(this.p2, this.p1);
        this.roundClock = ROUND_TIME;
        this.particles = [];
        this.state = 'playing';
        this.hud.roundLabel.textContent = `Round ${this.roundNum}`;
        this._showBanner(`ROUND ${this.roundNum}`, 1.0);
    }

    _endRound(winner) {
        if (this.state !== 'playing') return;
        if (winner === 1) this.p1Wins++;
        else if (winner === 2) this.p2Wins++;
        this._renderRoundPips();

        const matchOver = this.p1Wins >= ROUNDS_TO_WIN || this.p2Wins >= ROUNDS_TO_WIN;
        this.state = 'roundEnd';
        const text = winner === 1 ? 'K.O.' : winner === 2 ? 'K.O.' : 'TIME UP';
        this._showBanner(text, 1.6);

        setTimeout(() => {
            if (matchOver) {
                this.state = 'matchEnd';
                const youWon = this.p1Wins > this.p2Wins;
                document.getElementById('end-title').textContent = youWon ? 'You Win' : 'You Lose';
                showScreen('end-screen');
            } else {
                this.roundNum++;
                this._startRound();
            }
        }, 1700);
    }

    _renderRoundPips() {
        const fill = (el, n) => {
            el.innerHTML = '';
            for (let i = 0; i < ROUNDS_TO_WIN; i++) {
                const pip = document.createElement('div');
                pip.className = 'pip' + (i < n ? ' win' : '');
                el.appendChild(pip);
            }
        };
        fill(this.hud.p1rounds, this.p1Wins);
        fill(this.hud.p2rounds, this.p2Wins);
    }

    _showBanner(text, seconds) {
        this.hud.banner.textContent = text;
        this.hud.banner.classList.remove('hidden');
        this.bannerTimer = seconds;
    }

    loop = (t) => {
        const dt = Math.min(0.05, (t - this.lastTime) / 1000 || 0);
        this.lastTime = t;

        if (this.state === 'playing') this._update(dt);
        if (this.state === 'playing' || this.state === 'roundEnd') this._render();

        if (this.bannerTimer > 0) {
            this.bannerTimer -= dt;
            if (this.bannerTimer <= 0) this.hud.banner.classList.add('hidden');
        }

        Input.endFrame();
        requestAnimationFrame(this.loop);
    };

    start() {
        requestAnimationFrame((t) => { this.lastTime = t; this.loop(t); });
    }

    _humanIntent() {
        return {
            left:     Input.isDown('a'),
            right:    Input.isDown('d'),
            jump:     Input.wasPressed('w'),
            block:    Input.isDown('s'),
            light:    Input.wasPressed('j'),
            heavy:    Input.wasPressed('k'),
            dodge:    Input.wasPressed('l'),
            ultimate: Input.wasPressed('u'),
        };
    }

    _update(dt) {
        // Round timer
        this.roundClock -= dt;
        if (this.roundClock <= 0) {
            this.roundClock = 0;
            // higher HP wins on time-out
            if (this.p1.hp > this.p2.hp) this._endRound(1);
            else if (this.p2.hp > this.p1.hp) this._endRound(2);
            else this._endRound(0);
            return;
        }

        const p1Intent = this._humanIntent();
        const p2Intent = this.bot.nextIntent(dt);

        this.p1.applyIntent(p1Intent, dt, this.p2);
        this.p2.applyIntent(p2Intent, dt, this.p1);

        // Auto-face when idle (so back becomes block direction correctly)
        if (this.p1.canAct() && this.p1.state !== 'attack') this.p1.faceTowards(this.p2);
        if (this.p2.canAct() && this.p2.state !== 'attack') this.p2.faceTowards(this.p1);

        // Resolve hits
        this._resolveHit(this.p1, this.p2);
        this._resolveHit(this.p2, this.p1);

        // Resolve body overlap (push apart)
        this._separate(this.p1, this.p2);

        // Particles
        this._updateParticles(dt);

        // KO check
        if (this.p1.hp <= 0 && this.p2.hp <= 0) this._endRound(0);
        else if (this.p1.hp <= 0) this._endRound(2);
        else if (this.p2.hp <= 0) this._endRound(1);

        this._updateHUD();
    }

    _resolveHit(attacker, defender) {
        const ah = attacker.attackHitbox;
        if (!ah) return;
        if (attacker.hitTargetsThisAttack.has(defender)) return;
        const db = defender.hitbox;
        if (rectOverlap(ah, db)) {
            const result = defender.receiveHit(attacker, ah.def);
            if (result.hit) {
                attacker.hitTargetsThisAttack.add(defender);
                // Charge ult: attacker for landing, defender a little for being hit
                attacker.addUltCharge(ah.def.ult);
                defender.addUltCharge(ah.def.ult * 0.4);
                // Particles
                const px = (ah.x + ah.w / 2 + db.x + db.w / 2) / 2;
                const py = (db.y + db.h * 0.4);
                const color = result.blocked ? '#60a5fa' : '#ffcc00';
                for (let i = 0; i < (result.blocked ? 8 : 16); i++) {
                    this.particles.push({
                        x: px, y: py,
                        vx: (Math.random() - 0.5) * 240,
                        vy: -Math.random() * 220 - 40,
                        life: 0.4 + Math.random() * 0.3,
                        color,
                        size: 2 + Math.random() * 3,
                    });
                }
            }
        }
    }

    _separate(a, b) {
        const ab = a.hitbox, bb = b.hitbox;
        if (rectOverlap(ab, bb)) {
            const overlap = (ab.w / 2 + bb.w / 2) - Math.abs(a.x - b.x);
            if (overlap > 0) {
                const push = overlap / 2;
                if (a.x < b.x) { a.x -= push; b.x += push; }
                else           { a.x += push; b.x -= push; }
            }
        }
    }

    _updateParticles(dt) {
        for (const p of this.particles) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 800 * dt;
            p.life -= dt;
        }
        this.particles = this.particles.filter(p => p.life > 0);
    }

    _updateHUD() {
        const pct = (v, m) => Math.max(0, Math.min(100, (v / m) * 100)).toFixed(1) + '%';
        this.hud.p1hp.style.width = pct(this.p1.hp, STATS.maxHP);
        this.hud.p1st.style.width = pct(this.p1.stamina, STATS.maxStamina);
        this.hud.p1ult.style.width = pct(this.p1.ult, STATS.maxUlt);
        this.hud.p2hp.style.width = pct(this.p2.hp, STATS.maxHP);
        this.hud.p2st.style.width = pct(this.p2.stamina, STATS.maxStamina);
        this.hud.p2ult.style.width = pct(this.p2.ult, STATS.maxUlt);
        this.hud.roundTimer.textContent = Math.ceil(this.roundClock).toString().padStart(2, '0');
    }

    _render() {
        const ctx = this.ctx;
        const W = this.canvas.width, H = this.canvas.height;

        // Sky gradient
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#1e1b4b');
        sky.addColorStop(0.5, '#7c2d12');
        sky.addColorStop(1, '#0a0a14');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Distant city silhouette
        ctx.fillStyle = '#0f0f24';
        for (let i = 0; i < 12; i++) {
            const bx = i * 90 + 10;
            const bh = 80 + ((i * 53) % 100);
            ctx.fillRect(bx, STAGE.floorY - bh, 70, bh);
        }
        // window lights
        ctx.fillStyle = 'rgba(255, 204, 0, 0.4)';
        for (let i = 0; i < 60; i++) {
            const x = (i * 79) % W;
            const y = STAGE.floorY - 20 - ((i * 37) % 100);
            if (Math.random() > 0.7) ctx.fillRect(x, y, 3, 3);
        }

        // Floor
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(0, STAGE.floorY, W, H - STAGE.floorY);
        ctx.strokeStyle = '#ffcc00';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, STAGE.floorY);
        ctx.lineTo(W, STAGE.floorY);
        ctx.stroke();

        // Players
        this._drawPlayer(this.p1);
        this._drawPlayer(this.p2);

        // Particles
        for (const p of this.particles) {
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x, p.y, p.size, p.size);
        }
        ctx.globalAlpha = 1;
    }

    _drawPlayer(pl) {
        const ctx = this.ctx;
        const cx = pl.x;
        const cy = pl.y; // feet position (floor when grounded)
        const dir = pl.facing;
        const t = performance.now() / 1000;

        // Shadow scales with height off ground
        const heightOff = Math.max(0, STAGE.floorY - pl.y);
        const shadowScale = 1 - Math.min(0.65, heightOff / 300);
        ctx.fillStyle = `rgba(0,0,0,${0.45 * shadowScale})`;
        ctx.beginPath();
        ctx.ellipse(cx, STAGE.floorY + 4, 32 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // I-frame strobe
        const prevAlpha = ctx.globalAlpha;
        if (pl.iframeTimer > 0) ctx.globalAlpha = 0.45 + Math.abs(Math.sin(performance.now() / 40)) * 0.4;

        // Ultimate aura
        if (pl.state === 'attack' && pl.attackKind === 'ultimate') {
            const r = 60 + Math.sin(t * 25) * 8;
            const grad = ctx.createRadialGradient(cx, cy - 50, 10, cx, cy - 50, r);
            grad.addColorStop(0, 'rgba(192, 132, 252, 0.5)');
            grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy - 50, r, 0, Math.PI * 2);
            ctx.fill();
        } else if (pl.ult >= STATS.maxUlt) {
            // Subtle "ultimate ready" glow
            const r = 50 + Math.sin(t * 4) * 4;
            const grad = ctx.createRadialGradient(cx, cy - 50, 5, cx, cy - 50, r);
            grad.addColorStop(0, 'rgba(255, 204, 0, 0.15)');
            grad.addColorStop(1, 'rgba(255, 204, 0, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy - 50, r, 0, Math.PI * 2);
            ctx.fill();
        }

        // KO: draw lying-down ragdoll instead of standing skeleton
        if (pl.state === 'ko') {
            this._drawKO(cx, STAGE.floorY, dir, pl.palette);
        } else {
            const pose = this._computePose(pl, t);
            this._drawFighter(cx, cy, dir, pose, pl.palette, pl.flashTimer > 0);
        }

        ctx.globalAlpha = prevAlpha;

        // Block shield arc
        if (pl.blocking) {
            ctx.strokeStyle = 'rgba(96, 165, 250, 0.85)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx + dir * 16, cy - 60, 36, -Math.PI / 2 - 0.4, Math.PI / 2 + 0.4);
            ctx.stroke();
            // inner shimmer
            ctx.strokeStyle = 'rgba(191, 219, 254, 0.5)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(cx + dir * 16, cy - 60, 30, -Math.PI / 2 - 0.4, Math.PI / 2 + 0.4);
            ctx.stroke();
        }

        // Name tag above head
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pl.name, cx, cy - 122);
    }

    _computePose(pl, t) {
        // Convention (positive bend always means "natural anatomical bend"):
        //   shoulder/hip angle: 0 = straight down, +π/2 = forward (toward facing), -π/2 = back
        //   ARM bend (+1 sign): forearm rotates FORWARD relative to upper arm (toward face/chest)
        //   LEG bend (-1 sign): shin rotates BACKWARD relative to thigh (knee folds heel toward butt)
        const pose = {
            aerial: false,
            spineLean: 0,
            crouchY: 0,
            headDX: 0, headDY: 0,
            // Defaults: relaxed standing
            frontArm: { angle: 0.10, bend: 0.45 },
            backArm:  { angle: 0.05, bend: 0.50 },
            frontLeg: { angle: 0.10, bend: 0.18 },
            backLeg:  { angle: -0.10, bend: 0.18 },
        };

        if (pl.state === 'idle' || pl.state === 'block') {
            const bob = Math.sin(t * 2.6) * 1.2;
            pose.crouchY = bob;
            if (pl.state === 'block') {
                // High guard: both forearms up in front of face
                pose.frontArm = { angle: 1.05, bend: 1.55 };
                pose.backArm  = { angle: 0.95, bend: 1.65 };
                pose.spineLean = -4;
                pose.frontLeg = { angle: 0.10, bend: 0.42 };
                pose.backLeg  = { angle: -0.10, bend: 0.42 };
            } else {
                // Fighter stance: lead arm out, rear hand guarding chin.
                // Both legs nearly vertical with mirrored slight spread (shoulder-width).
                pose.frontArm = { angle: 0.55, bend: 1.10 };
                pose.backArm  = { angle: 0.30, bend: 1.30 };
                pose.frontLeg = { angle: 0.10, bend: 0.28 };
                pose.backLeg  = { angle: -0.10, bend: 0.28 };
            }
        } else if (pl.state === 'walk') {
            const phase = pl.walkPhase;
            const swing = 0.45;
            // Cosine: front leg forward at phase=0, back leg forward at phase=π
            pose.frontLeg.angle =  Math.cos(phase) * swing;
            pose.backLeg.angle  = -Math.cos(phase) * swing;
            // Trailing leg bends knee (lifting heel) — leading leg stays straight to land
            pose.frontLeg.bend = 0.15 + Math.max(0, -Math.cos(phase)) * 0.65;
            pose.backLeg.bend  = 0.15 + Math.max(0,  Math.cos(phase)) * 0.65;
            // Arms counter-swing
            pose.frontArm.angle = -Math.cos(phase) * 0.35 + 0.25;
            pose.backArm.angle  =  Math.cos(phase) * 0.35 + 0.20;
            pose.frontArm.bend = 0.95;
            pose.backArm.bend = 1.05;
            pose.crouchY = Math.abs(Math.sin(phase * 2)) * 2;
        } else if (pl.state === 'jump') {
            // Aerial: knees tucked, arms back and slightly raised
            pose.aerial = true;
            pose.frontLeg = { angle: 0.40, bend: 1.50 };
            pose.backLeg  = { angle: 0.30, bend: 1.40 };
            pose.frontArm = { angle: -0.55, bend: 0.90 };
            pose.backArm  = { angle: -0.65, bend: 0.90 };
            pose.crouchY = -2;
            pose.spineLean = -6;
        } else if (pl.state === 'dodge') {
            // Low rolling crouch (IK lowers pelvis automatically)
            pose.spineLean = 16;
            pose.frontArm = { angle: 0.95, bend: 1.40 };
            pose.backArm  = { angle: 0.70, bend: 1.40 };
            pose.frontLeg = { angle:  0.50, bend: 1.10 };
            pose.backLeg  = { angle: -0.30, bend: 0.55 };
        } else if (pl.state === 'hit') {
            pose.spineLean = -22;
            pose.frontArm = { angle: -0.70, bend: 0.50 };
            pose.backArm  = { angle: -0.95, bend: 0.55 };
            pose.frontLeg = { angle:  0.30, bend: 0.45 };
            pose.backLeg  = { angle: -0.30, bend: 0.45 };
            pose.headDY = -3;
        } else if (pl.state === 'attack') {
            const k = pl.attackKind;
            const ph = pl.attackPhase;
            // Attack stance baseline — both feet planted, mirrored stance
            pose.frontLeg = { angle: 0.10, bend: 0.32 };
            pose.backLeg  = { angle: -0.10, bend: 0.32 };
            pose.backArm  = { angle: 0.30, bend: 1.40 };

            if (k === 'light') {
                if (ph === 'windup') {
                    pose.frontArm = { angle: -0.10, bend: 1.55 };
                    pose.spineLean = -3;
                } else if (ph === 'active') {
                    // Straight jab — front arm fully extended
                    pose.frontArm = { angle: Math.PI / 2 + 0.05, bend: 0.05 };
                    pose.spineLean = 6;
                    pose.backArm  = { angle: -0.20, bend: 1.40 };
                } else {
                    pose.frontArm = { angle: 0.85, bend: 0.95 };
                }
            } else if (k === 'heavy') {
                if (ph === 'windup') {
                    // Cock rear hand back (telegraph)
                    pose.frontArm = { angle: 0.40, bend: 1.30 };
                    pose.backArm  = { angle: -0.95, bend: 1.65 };
                    pose.spineLean = -12;
                } else if (ph === 'active') {
                    // Cross from rear hand
                    pose.frontArm = { angle: 0.30, bend: 1.30 };
                    pose.backArm  = { angle: Math.PI / 2 + 0.15, bend: 0.05 };
                    pose.spineLean = 14;
                } else {
                    pose.frontArm = { angle: 0.65, bend: 1.10 };
                    pose.backArm  = { angle: 0.50, bend: 1.20 };
                    pose.spineLean = 4;
                }
            } else if (k === 'ultimate') {
                // Roundhouse kick with the front leg.
                // Back leg keeps grounded (IK plants it on floor).
                if (ph === 'windup') {
                    pose.spineLean = -8;
                    pose.frontLeg = { angle: 0.80, bend: 1.70 };
                    pose.backLeg  = { angle: -0.10, bend: 0.32 };
                    pose.frontArm = { angle: 0.85, bend: 1.10 };
                    pose.backArm  = { angle: -0.55, bend: 1.00 };
                } else if (ph === 'active') {
                    pose.frontLeg = { angle: Math.PI / 2 + 0.10, bend: 0.05 };
                    pose.backLeg  = { angle: -0.10, bend: 0.32 };
                    pose.spineLean = -18;
                    pose.frontArm = { angle: 0.40, bend: 1.05 };
                    pose.backArm  = { angle: -1.10, bend: 0.85 };
                } else {
                    pose.frontLeg = { angle: 0.30, bend: 0.45 };
                    pose.backLeg  = { angle: -0.10, bend: 0.32 };
                    pose.spineLean = 2;
                }
            }
        }
        return pose;
    }

    _drawFighter(cx, cy, dir, pose, pal, flash) {
        const ctx = this.ctx;
        const skin = flash ? '#ffffff' : pal.skin;
        const gi   = flash ? '#ffffff' : pal.gi;
        const giDk = flash ? '#dddddd' : pal.giDark;
        const pants= flash ? '#ffffff' : pal.pants;
        const pantsDk = flash ? '#dddddd' : shade(pants, -18);
        const trim = pal.trim;
        const hair = flash ? '#ffffff' : pal.hair;

        const torsoH = 38;
        const torsoW = 32;
        const legL1 = 26, legL2 = 24;
        const armL1 = 22, armL2 = 22;
        const headR = 13;
        const neck  = 8;

        const lean = (pose.spineLean || 0) * Math.PI / 180;
        const crouchY = pose.crouchY || 0;

        // IK: how far does each foot drop below the hip given the leg pose?
        // (knees bend backward → shin angle = hipAngle - bend)
        const footDrop = (leg) =>
            legL1 * Math.cos(leg.angle) +
            legL2 * Math.cos(leg.angle - leg.bend);

        const flDrop = footDrop(pose.frontLeg);
        const blDrop = footDrop(pose.backLeg);

        // Place pelvis so the lower foot lands at cy. Aerial poses skip IK
        // (mid-jump the body floats — feet hover, that's correct).
        const pelvisX = cx;
        let pelvisY;
        if (pose.aerial) {
            pelvisY = cy - (legL1 + legL2) + crouchY;
        } else {
            pelvisY = cy - Math.max(flDrop, blDrop) + crouchY;
        }

        const chestX = pelvisX + Math.sin(lean) * torsoH * dir;
        const chestY = pelvisY - Math.cos(lean) * torsoH;
        const headX  = chestX + Math.sin(lean) * (neck + headR) * dir + (pose.headDX || 0);
        const headY  = chestY - Math.cos(lean) * (neck + headR) + (pose.headDY || 0);

        // Shoulders/hips. The "front" side (toward facing dir) sits closer to camera
        // because of the slight 3/4 turn — make it a touch wider so the chest is visible.
        const sFront = { x: chestX + (torsoW / 2)     * dir, y: chestY + 4 };
        const sBack  = { x: chestX - (torsoW / 2 - 4) * dir, y: chestY + 6 };
        const hFront = { x: pelvisX + (torsoW / 2 - 5) * dir, y: pelvisY };
        const hBack  = { x: pelvisX - (torsoW / 2 - 8) * dir, y: pelvisY + 1 };

        // bendSign: +1 → forearm bends FORWARD (elbow), -1 → shin bends BACKWARD (knee)
        const limb = (start, angle, bend, L1, L2, bendSign) => {
            const elbow = {
                x: start.x + L1 * Math.sin(angle) * dir,
                y: start.y + L1 * Math.cos(angle),
            };
            const fa = angle + bend * bendSign;
            const end = {
                x: elbow.x + L2 * Math.sin(fa) * dir,
                y: elbow.y + L2 * Math.cos(fa),
            };
            return { elbow, end };
        };

        const fa = limb(sFront, pose.frontArm.angle, pose.frontArm.bend, armL1, armL2, +1);
        const ba = limb(sBack,  pose.backArm.angle,  pose.backArm.bend,  armL1, armL2, +1);
        const fl = limb(hFront, pose.frontLeg.angle, pose.frontLeg.bend, legL1, legL2, -1);
        const bl = limb(hBack,  pose.backLeg.angle,  pose.backLeg.bend,  legL1, legL2, -1);

        // ── DRAW ORDER (back to front) ──
        // back leg → front leg → torso → head → back arm → front arm
        // Both legs render BEHIND the torso so the body reads as one clean
        // silhouette; both arms render OVER the torso for a clear front view.

        // Back leg
        drawSegment(ctx, hBack, bl.elbow, bl.end, pantsDk, shade(pantsDk, -10), 13, 11);
        drawFoot(ctx, bl.end, dir, '#0a0a0a');

        // Front leg (also behind torso)
        drawSegment(ctx, hFront, fl.elbow, fl.end, pants, shade(pants, -10), 14, 12);
        drawFoot(ctx, fl.end, dir, '#0a0a0a');

        // Torso (gi jacket) — quad from shoulders to hips
        const beltY = pelvisY - 4;
        const beltL = { x: pelvisX - (torsoW / 2 - 2) * dir, y: beltY };
        const beltR = { x: pelvisX + (torsoW / 2 - 2) * dir, y: beltY };

        ctx.fillStyle = gi;
        ctx.beginPath();
        ctx.moveTo(sBack.x, sBack.y);
        ctx.lineTo(sFront.x, sFront.y);
        ctx.lineTo(beltR.x, beltR.y);
        ctx.lineTo(beltL.x, beltL.y);
        ctx.closePath();
        ctx.fill();

        // Front-facing V-neck (gi opening showing chest)
        const collarX = (sBack.x + sFront.x) / 2;
        const collarY = (sBack.y + sFront.y) / 2 + 2;
        const vDepth = (torsoH - 18);
        const vBottomX = (beltL.x + beltR.x) / 2;
        const vBottomY = collarY + vDepth;
        // Dark gi underlayer (collar/lapels)
        ctx.fillStyle = giDk;
        ctx.beginPath();
        ctx.moveTo(collarX - 9, collarY);
        ctx.lineTo(collarX + 9, collarY);
        ctx.lineTo(vBottomX, vBottomY);
        ctx.closePath();
        ctx.fill();
        // Skin/inner shirt visible through the V
        ctx.fillStyle = shade(skin, -10);
        ctx.beginPath();
        ctx.moveTo(collarX - 5, collarY + 1);
        ctx.lineTo(collarX + 5, collarY + 1);
        ctx.lineTo(vBottomX, vBottomY - 4);
        ctx.closePath();
        ctx.fill();

        // Pectoral hint (subtle horizontal shading)
        ctx.strokeStyle = shade(gi, -18);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sBack.x + 3 * dir, chestY + 16);
        ctx.lineTo(sFront.x - 3 * dir, chestY + 16);
        ctx.stroke();

        // Belt
        ctx.fillStyle = trim;
        ctx.beginPath();
        ctx.moveTo(beltL.x, beltL.y);
        ctx.lineTo(beltR.x, beltR.y);
        ctx.lineTo(beltR.x, beltR.y + 7);
        ctx.lineTo(beltL.x, beltL.y + 7);
        ctx.closePath();
        ctx.fill();
        // Belt edge shadow
        ctx.fillStyle = shade(trim, -30);
        ctx.fillRect(beltL.x, beltY + 6, beltR.x - beltL.x, 1);
        // Centered belt knot + dangling tails
        const knotX = (beltL.x + beltR.x) / 2;
        ctx.fillStyle = shade(trim, -25);
        ctx.fillRect(knotX - 5, beltY + 4, 10, 8);
        ctx.fillStyle = trim;
        ctx.fillRect(knotX - 4, beltY + 11, 3, 9);
        ctx.fillRect(knotX + 1, beltY + 11, 3, 9);

        // Neck
        ctx.strokeStyle = skin;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(chestX, chestY + 2);
        ctx.lineTo(headX, headY + headR - 2);
        ctx.stroke();

        // ── HEAD (front 3/4 view) ──
        // Face oval
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(headX, headY, headR, 0, Math.PI * 2);
        ctx.fill();
        // Jaw shadow under chin
        ctx.fillStyle = shade(skin, -20);
        ctx.beginPath();
        ctx.arc(headX, headY + 3, headR - 1, 0.25, Math.PI - 0.25);
        ctx.fill();
        // Hair: full top with slight forward tilt in facing dir
        ctx.fillStyle = hair;
        ctx.beginPath();
        ctx.arc(headX, headY - 1, headR + 1, Math.PI - 0.1, Math.PI * 2 + 0.1);
        ctx.lineTo(headX - (headR + 1), headY - 1);
        ctx.closePath();
        ctx.fill();
        // Side bangs (sweep toward facing direction)
        ctx.fillStyle = hair;
        ctx.beginPath();
        ctx.moveTo(headX - headR + 1, headY - 2);
        ctx.lineTo(headX + dir * (headR - 2), headY + 4);
        ctx.lineTo(headX + dir * (headR - 5), headY + 2);
        ctx.closePath();
        ctx.fill();
        // Headband across forehead
        ctx.fillStyle = trim;
        ctx.fillRect(headX - headR - 1, headY - 1, (headR + 1) * 2, 4);
        ctx.fillStyle = shade(trim, -25);
        ctx.fillRect(headX - headR - 1, headY + 2, (headR + 1) * 2, 1);
        // Headband tail trailing behind
        ctx.fillStyle = shade(trim, -10);
        ctx.beginPath();
        ctx.moveTo(headX - dir * (headR - 1), headY + 1);
        ctx.lineTo(headX - dir * (headR + 9), headY + 7);
        ctx.lineTo(headX - dir * (headR + 7), headY + 12);
        ctx.lineTo(headX - dir * (headR - 1), headY + 4);
        ctx.closePath();
        ctx.fill();

        // Two eyes — front-facing with a slight 3/4 offset toward facing dir
        const eyeY = headY + 4;
        const eyeOffset = dir * 1; // shifts both eyes a hair toward facing
        // Eye whites
        ctx.fillStyle = '#fff';
        ctx.fillRect(headX - 5 + eyeOffset, eyeY, 4, 3);
        ctx.fillRect(headX + 1 + eyeOffset, eyeY, 4, 3);
        // Pupils (look toward opponent)
        ctx.fillStyle = '#0a0a0a';
        ctx.fillRect(headX - 4 + eyeOffset + dir, eyeY, 2, 3);
        ctx.fillRect(headX + 2 + eyeOffset + dir, eyeY, 2, 3);
        // Eyebrows (angry fighter look)
        ctx.strokeStyle = hair;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(headX - 6 + eyeOffset, eyeY - 1);
        ctx.lineTo(headX - 1 + eyeOffset, eyeY);
        ctx.moveTo(headX + 1 + eyeOffset, eyeY);
        ctx.lineTo(headX + 6 + eyeOffset, eyeY - 1);
        ctx.stroke();
        // Nose hint (tiny shadow line)
        ctx.strokeStyle = shade(skin, -25);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(headX + dir, eyeY + 3);
        ctx.lineTo(headX + dir * 2, eyeY + 6);
        ctx.stroke();
        // Mouth
        ctx.strokeStyle = '#5a2a1a';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(headX - 3, headY + 10);
        ctx.lineTo(headX + 3, headY + 10);
        ctx.stroke();

        // Back arm — drawn on top of torso so it's visible from the front.
        // Slightly darker/thinner than the front arm to keep depth cues.
        drawSegment(ctx, sBack, ba.elbow, ba.end, shade(gi, -14), shade(skin, -10), 11, 9);
        drawHand(ctx, ba.end, shade(skin, -10));

        // Front arm (drawn last so punches read clearly)
        drawSegment(ctx, sFront, fa.elbow, fa.end, gi, skin, 12, 10);
        drawHand(ctx, fa.end, skin);
    }

    _drawKO(cx, floorY, dir, pal) {
        const ctx = this.ctx;
        const y = floorY - 8;
        // Body lying flat, head facing up
        ctx.fillStyle = pal.gi;
        ctx.fillRect(cx - 30 * dir, y - 12, 60, 16);
        ctx.fillStyle = pal.pants;
        ctx.fillRect(cx + 10 * dir, y - 8, 40 * dir, 12);
        // Head
        ctx.fillStyle = pal.skin;
        ctx.beginPath();
        ctx.arc(cx - 36 * dir, y - 6, 12, 0, Math.PI * 2);
        ctx.fill();
        // Hair
        ctx.fillStyle = pal.hair;
        ctx.beginPath();
        ctx.arc(cx - 36 * dir, y - 10, 12, Math.PI, 0);
        ctx.fill();
        // X eyes
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        const ex = cx - 36 * dir;
        ctx.beginPath();
        ctx.moveTo(ex - 5, y - 8); ctx.lineTo(ex - 1, y - 4);
        ctx.moveTo(ex - 1, y - 8); ctx.lineTo(ex - 5, y - 4);
        ctx.moveTo(ex + 2, y - 8); ctx.lineTo(ex + 6, y - 4);
        ctx.moveTo(ex + 6, y - 8); ctx.lineTo(ex + 2, y - 4);
        ctx.stroke();
        // Belt
        ctx.fillStyle = pal.trim;
        ctx.fillRect(cx - 4 * dir, y - 12, 12, 16);
    }
}

function drawSegment(ctx, a, b, c, color1, color2, w1, w2) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = color1;
    ctx.lineWidth = w1;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = color2;
    ctx.lineWidth = w2;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.stroke();
}

function drawHand(ctx, p, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
    // knuckle line
    ctx.strokeStyle = shade(color, -25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x - 4, p.y - 2);
    ctx.lineTo(p.x + 4, p.y - 2);
    ctx.stroke();
}

function drawFoot(ctx, p, dir, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(p.x + dir * 4, p.y, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();
}

function shade(hex, percent) {
    // percent: -100 (black) to +100 (white)
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const num = parseInt(h, 16);
    let r = (num >> 16) & 0xff;
    let g = (num >> 8) & 0xff;
    let b = num & 0xff;
    const f = percent / 100;
    if (percent >= 0) {
        r = Math.round(r + (255 - r) * f);
        g = Math.round(g + (255 - g) * f);
        b = Math.round(b + (255 - b) * f);
    } else {
        r = Math.round(r * (1 + f));
        g = Math.round(g * (1 + f));
        b = Math.round(b * (1 + f));
    }
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function rectOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
}

function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}
