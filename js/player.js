// Shared fighter logic for both the human player and the bot.
// The "intent" object is the abstraction the bot/human share — both produce
// the same shape, and Player.applyIntent decides what actually happens.

const STAGE = {
    floorY: 460,
    leftWall: 40,
    rightWall: 984,
};

const STATS = {
    maxHP: 100,
    maxStamina: 100,
    maxUlt: 100,
    walkSpeed: 220,        // px / sec
    jumpVelocity: -620,
    gravity: 1700,
    staminaRegen: 18,      // per sec while idle
    blockStaminaDrain: 14, // per sec while blocking
    dodgeDuration: 0.32,
    dodgeIFrames: 0.22,
    dodgeStamina: 25,
    dodgeSpeed: 480,
    light:  { dmg: 7,  stamina: 8,  windup: 0.07, active: 0.10, recover: 0.18, range: 90,  push: 60,  hitstun: 0.18, ult: 6 },
    heavy:  { dmg: 16, stamina: 22, windup: 0.20, active: 0.12, recover: 0.32, range: 105, push: 140, hitstun: 0.34, ult: 12 },
    ultimate:{dmg: 38, stamina: 0,  windup: 0.30, active: 0.20, recover: 0.45, range: 130, push: 260, hitstun: 0.55, ult: 0 },
    blockMitigation: 0.78, // 78% damage reduced when guarding correctly
    chipDamage: 0.10,      // chip damage taken through guard
};

class Player {
    constructor({ x, color, facing, name, palette }) {
        this.x = x;
        this.y = STAGE.floorY;
        this.vx = 0;
        this.vy = 0;
        this.w = 56;
        this.h = 110;
        this.color = color;
        this.facing = facing; // 1 = right, -1 = left
        this.name = name;
        this.palette = palette;
        this.walkPhase = 0; // accumulator for walk cycle

        this.hp = STATS.maxHP;
        this.stamina = STATS.maxStamina;
        this.ult = 0;

        this.state = 'idle'; // idle, walk, jump, block, attack, dodge, hit, ko
        this.attackKind = null; // light | heavy | ultimate
        this.attackTimer = 0;
        this.attackPhase = null; // windup | active | recover
        this.hitTargetsThisAttack = new Set();

        this.dodgeTimer = 0;
        this.iframeTimer = 0;
        this.hitstunTimer = 0;
        this.blocking = false;

        this.flashTimer = 0; // visual feedback
        this.airDodgeUsed = false; // resets on landing — one air dodge per jump
    }

    get onGround() { return this.y >= STAGE.floorY - 0.01 && this.vy >= 0; }

    get hitbox() {
        // Used for hit detection ON this player (their body)
        return { x: this.x - this.w / 2, y: this.y - this.h, w: this.w, h: this.h };
    }

    get attackHitbox() {
        if (this.state !== 'attack' || this.attackPhase !== 'active') return null;
        const def = STATS[this.attackKind];
        const reach = def.range;
        const ax = this.facing === 1 ? this.x + 10 : this.x - 10 - reach;
        return { x: ax, y: this.y - this.h * 0.75, w: reach, h: this.h * 0.55, def };
    }

    canAct() {
        return this.state !== 'attack' && this.state !== 'dodge'
            && this.state !== 'hit' && this.state !== 'ko' && this.hitstunTimer <= 0;
    }

    faceTowards(other) {
        if (!this.canAct()) return;
        if (other.x > this.x) this.facing = 1;
        else if (other.x < this.x) this.facing = -1;
    }

    applyIntent(intent, dt, opponent) {
        if (this.state === 'ko') return;

        // Hitstun ticks down regardless of intent
        if (this.hitstunTimer > 0) {
            this.hitstunTimer -= dt;
            if (this.hitstunTimer <= 0 && this.state === 'hit') this.state = 'idle';
        }
        if (this.iframeTimer > 0) this.iframeTimer -= dt;
        if (this.flashTimer > 0) this.flashTimer -= dt;

        // Active attack progresses through windup → active → recover
        if (this.state === 'attack') {
            this.attackTimer -= dt;
            if (this.attackTimer <= 0) {
                const def = STATS[this.attackKind];
                if (this.attackPhase === 'windup') {
                    this.attackPhase = 'active';
                    this.attackTimer = def.active;
                    this.hitTargetsThisAttack.clear();
                } else if (this.attackPhase === 'active') {
                    this.attackPhase = 'recover';
                    this.attackTimer = def.recover;
                } else {
                    this.state = 'idle';
                    this.attackKind = null;
                    this.attackPhase = null;
                }
            }
        }

        if (this.state === 'dodge') {
            this.dodgeTimer -= dt;
            if (this.dodgeTimer <= 0) this.state = 'idle';
        }

        // Movement input only when actionable
        let movingX = 0;
        this.blocking = false;

        if (this.canAct()) {
            // Block
            if (intent.block && this.onGround && this.stamina > 0) {
                this.blocking = true;
                this.state = 'block';
                this.stamina = Math.max(0, this.stamina - STATS.blockStaminaDrain * dt);
                this.faceTowards(opponent);
            } else {
                // Movement
                if (intent.left)  movingX -= 1;
                if (intent.right) movingX += 1;

                if (intent.jump && this.onGround) {
                    this.vy = STATS.jumpVelocity;
                    this.state = 'jump';
                    this.airDodgeUsed = false;
                }

                if (intent.dodge && this.stamina >= STATS.dodgeStamina) {
                    if (this.onGround) {
                        // Ground roll dodge
                        this.state = 'dodge';
                        this.dodgeTimer = STATS.dodgeDuration;
                        this.iframeTimer = STATS.dodgeIFrames;
                        this.stamina -= STATS.dodgeStamina;
                        const ddir = movingX !== 0 ? movingX : -this.facing;
                        this.vx = ddir * STATS.dodgeSpeed;
                    } else if (!this.airDodgeUsed) {
                        // Air dodge — burst left or right (or back if no input)
                        this.airDodgeUsed = true;
                        this.iframeTimer = STATS.dodgeIFrames * 0.7;
                        this.stamina -= STATS.dodgeStamina * 0.6;
                        const ddir = movingX !== 0 ? movingX : -this.facing;
                        this.vx = ddir * STATS.dodgeSpeed * 1.15;
                        // small upward boost for hangtime / SF-style float
                        this.vy = Math.min(this.vy, -160);
                        this.flashTimer = 0.1;
                    }
                }

                // Attacks (must have enough stamina). Ultimate ignores stamina but needs full ult gauge.
                if (intent.ultimate && this.ult >= STATS.maxUlt) {
                    this._startAttack('ultimate');
                    this.ult = 0;
                    this.faceTowards(opponent);
                } else if (intent.heavy && this.stamina >= STATS.heavy.stamina) {
                    this._startAttack('heavy');
                    this.stamina -= STATS.heavy.stamina;
                    this.faceTowards(opponent);
                } else if (intent.light && this.stamina >= STATS.light.stamina) {
                    this._startAttack('light');
                    this.stamina -= STATS.light.stamina;
                    this.faceTowards(opponent);
                }

                if (this.state === 'idle' && movingX !== 0 && this.onGround) {
                    this.state = 'walk';
                }
                if (this.state === 'walk' && movingX === 0 && this.onGround) {
                    this.state = 'idle';
                }
            }
        }

        // Walk cycle phase advances with horizontal velocity
        if (this.state === 'walk') {
            this.walkPhase += Math.abs(this.vx) * dt * 0.04;
        }

        // Apply horizontal velocity
        if (this.state === 'dodge') {
            // vx already set; decay slightly so dodge feels weighty
            this.vx *= Math.pow(0.6, dt * 60 / 60);
        } else if (this.canAct() || this.state === 'jump') {
            this.vx = movingX * STATS.walkSpeed * (this.onGround ? 1 : 0.7);
        } else {
            this.vx *= 0.85; // friction during attack/hit
        }

        // Gravity
        this.vy += STATS.gravity * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        if (this.y >= STAGE.floorY) {
            this.y = STAGE.floorY;
            this.vy = 0;
            if (this.state === 'jump') this.state = 'idle';
            this.airDodgeUsed = false;
        }

        // Wall clamp
        if (this.x < STAGE.leftWall + this.w / 2) this.x = STAGE.leftWall + this.w / 2;
        if (this.x > STAGE.rightWall - this.w / 2) this.x = STAGE.rightWall - this.w / 2;

        // Stamina regen (not while blocking, not while attacking)
        if (!this.blocking && this.state !== 'attack' && this.state !== 'dodge') {
            this.stamina = Math.min(STATS.maxStamina, this.stamina + STATS.staminaRegen * dt);
        }
    }

    _startAttack(kind) {
        this.state = 'attack';
        this.attackKind = kind;
        this.attackPhase = 'windup';
        this.attackTimer = STATS[kind].windup;
        this.hitTargetsThisAttack.clear();
    }

    receiveHit(attacker, def) {
        if (this.iframeTimer > 0 || this.state === 'ko') return { hit: false };

        let dmg = def.dmg;
        let blocked = false;
        // Block works if facing the attacker and grounded, NOT mid-attack/dodge
        const facingAttacker = (attacker.x > this.x && this.facing === 1) ||
                               (attacker.x < this.x && this.facing === -1);
        if (this.blocking && facingAttacker && this.onGround) {
            dmg = dmg * (1 - STATS.blockMitigation) + dmg * STATS.chipDamage;
            blocked = true;
        }

        this.hp = Math.max(0, this.hp - dmg);
        this.flashTimer = 0.15;
        if (this.hp <= 0) {
            this.state = 'ko';
            this.vx = -attacker.facing * 200;
            this.vy = -300;
            return { hit: true, blocked, dmg, ko: true };
        }
        if (!blocked) {
            this.state = 'hit';
            this.hitstunTimer = def.hitstun;
            this.vx = attacker.facing * (def.push * 0.6);
            this.vy = -180;
        } else {
            // small block pushback
            this.vx = attacker.facing * (def.push * 0.25);
        }
        return { hit: true, blocked, dmg, ko: false };
    }

    addUltCharge(amount) {
        this.ult = Math.min(STATS.maxUlt, this.ult + amount);
    }

    distanceTo(other) {
        return Math.abs(this.x - other.x);
    }
}
