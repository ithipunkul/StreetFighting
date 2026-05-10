// Bot AI: produces the same intent shape as the human player.
// Uses a small reactive policy: react to opponent state, manage stamina,
// keep distance, punish recovery frames, fire ultimate when safe-ish.

class BotController {
    constructor(self, opponent) {
        this.self = self;
        this.opp = opponent;
        this.decisionTimer = 0;
        this.currentPlan = null;
        this.reactionDelay = 0; // simulated reaction time after opponent acts
    }

    // Returns the same intent object Player.applyIntent expects.
    nextIntent(dt) {
        const me = this.self;
        const op = this.opp;

        // Default no-op intent
        const intent = {
            left: false, right: false, jump: false,
            block: false, dodge: false,
            light: false, heavy: false, ultimate: false,
        };

        if (me.state === 'ko' || op.state === 'ko') return intent;

        const dist = me.distanceTo(op);
        const towards = op.x > me.x ? 'right' : 'left';
        const away    = op.x > me.x ? 'left'  : 'right';

        // React to opponent attacking — block or dodge
        const oppAttacking = op.state === 'attack' && op.attackPhase !== 'recover';
        if (oppAttacking && dist < 160) {
            // 60% block, 30% dodge, 10% counter-attack tactic
            const r = this._stableRand('react');
            if (r < 0.6 && me.stamina > 10) {
                intent.block = true;
                return intent;
            } else if (r < 0.9 && me.stamina >= 25 && me.onGround) {
                intent.dodge = true;
                // dodge sideways away
                intent[away] = true;
                return intent;
            }
            // else falls through to attack — risky punish
        }

        // Use Ultimate when full and opponent is in range and not iframe
        if (me.ult >= 100 && dist < 160 && op.iframeTimer <= 0 && me.canAct()) {
            // Close in if a touch out of range
            if (dist > 100) intent[towards] = true;
            intent.ultimate = true;
            return intent;
        }

        // Punish recovery frames
        if (op.state === 'attack' && op.attackPhase === 'recover' && dist < 130 && me.canAct()) {
            if (me.stamina >= 22 && this._stableRand('punish') < 0.6) intent.heavy = true;
            else if (me.stamina >= 8) intent.light = true;
            if (dist > 90) intent[towards] = true;
            return intent;
        }

        // Refresh tactical plan periodically
        this.decisionTimer -= dt;
        if (this.decisionTimer <= 0 || !this.currentPlan) {
            this.decisionTimer = 0.25 + Math.random() * 0.45;
            this.currentPlan = this._choosePlan(dist);
        }

        switch (this.currentPlan) {
            case 'approach':
                intent[towards] = true;
                if (me.onGround && this._stableRand('jumpIn') < 0.04) intent.jump = true;
                break;
            case 'retreat':
                intent[away] = true;
                if (me.stamina < 30) {
                    // brief block to let stamina tick — actually no, blocking drains stamina
                    // just keep distance
                }
                break;
            case 'attack_light':
                if (dist > 80) intent[towards] = true;
                else if (me.stamina >= 8) intent.light = true;
                break;
            case 'attack_heavy':
                if (dist > 95) intent[towards] = true;
                else if (me.stamina >= 22) intent.heavy = true;
                else intent.light = me.stamina >= 8;
                break;
            case 'spaceing':
                // tap walk back and forth
                if (Math.sin(performance.now() / 300) > 0) intent[towards] = true;
                else intent[away] = true;
                break;
            case 'jump_in':
                if (me.onGround) intent.jump = true;
                intent[towards] = true;
                break;
        }

        return intent;
    }

    _choosePlan(dist) {
        const me = this.self;
        const lowStam = me.stamina < 25;
        const lowHP = me.hp < 30;

        // far away
        if (dist > 280) {
            if (lowStam) return 'spaceing';
            return Math.random() < 0.7 ? 'approach' : 'jump_in';
        }
        // mid range
        if (dist > 130) {
            if (lowStam) return 'retreat';
            const r = Math.random();
            if (r < 0.45) return 'approach';
            if (r < 0.75) return 'attack_heavy';
            return 'spaceing';
        }
        // close range
        if (lowStam) return 'retreat';
        const r = Math.random();
        if (lowHP && r < 0.35) return 'retreat';
        if (r < 0.45) return 'attack_light';
        if (r < 0.75) return 'attack_heavy';
        if (r < 0.9)  return 'attack_light';
        return 'retreat';
    }

    _stableRand(_key) {
        // light wrapper so we could deterministic-seed later if wanted
        return Math.random();
    }
}
