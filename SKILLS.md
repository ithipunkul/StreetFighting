# SKILLS.md — Technical Skill Map

This file maps game features to the technical skills required to implement them.

## Core Technologies

| Area | Technology |
|------|------------|
| Structure | HTML5 |
| Styling | CSS3 (animations, transitions) |
| Logic | Vanilla JavaScript (ES6+) |
| Rendering | HTML5 Canvas API |

## Feature Skills

### Game Loop
- `requestAnimationFrame` for smooth 60fps rendering
- Delta-time based physics updates
- State machine: `MENU → PLAYING → ROUND_END → MATCH_END`

### Player & Stats System
- Class-based entity model (`Player`, `Bot` extending a base `Fighter` class)
- HP bar, Stamina bar, Ultimate gauge rendered on Canvas
- Stamina regeneration over time (timer-based)
- Ultimate gauge charging on hit dealt/received

### Input Handling
- `keydown` / `keyup` event listeners for hotkeys
- Input map for Player 1 actions
- Guard input held-state detection

### Combat Mechanics
- Hitbox collision detection (AABB — Axis-Aligned Bounding Box)
- Attack frames and active-frame windows
- Guard damage reduction
- Dodge invincibility frames

### Animation
- Sprite-sheet frame sequencer or CSS-based character animation
- State-driven animation: idle, walk, jump, attack, guard, dodge, ultimate, hurt, KO

### Bot AI
- Finite State Machine (FSM): `IDLE → APPROACH → ATTACK → DEFEND → DODGE → ULTIMATE`
- Reaction timers with slight random delay to simulate human-like response
- Probability weights for action selection based on distance and HP

### Round & Match Management
- Round counter (BO3 logic)
- Round reset: restore HP/stamina, reposition players
- Match result screen with replay / exit options

### UI / Screens
- Opening screen with title and "Click to Play" button
- In-game HUD: HP bars, stamina bars, ultimate gauges, round indicators
- Round result overlay ("Round X — Win/Lose")
- Match result screen ("You Win" / "You Lose")
