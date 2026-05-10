// Boots the game and wires up the menu / end-screen buttons.


window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    const game = new Game(canvas);
    game.start();

    // Scale the gameplay stage to fit the viewport while preserving aspect.
    const stage = document.querySelector('.game-stage');
    const STAGE_W = 1024, STAGE_H = 540;
    const fitStage = () => {
        const sx = window.innerWidth  / STAGE_W;
        const sy = window.innerHeight / STAGE_H;
        const s = Math.min(sx, sy, 1.4); // cap upscaling so it doesn't get cartoon-huge
        stage.style.setProperty('--stage-scale', s.toFixed(4));
    };
    fitStage();
    window.addEventListener('resize', fitStage);

    document.getElementById('play-btn').addEventListener('click', () => {
        showScreen('game-screen');
        game.startMatch();
    });

    document.getElementById('rematch-btn').addEventListener('click', () => {
        showScreen('game-screen');
        game.startMatch();
    });

    document.getElementById('home-btn').addEventListener('click', () => {
        game.returnToMenu();
        showScreen('menu-screen');
    });
});
