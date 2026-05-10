// Tracks raw keyboard state and edge-triggered "pressed this frame" events.
const Input = (() => {
    const held = new Set();
    const pressedThisFrame = new Set();

    window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        if (!held.has(k)) pressedThisFrame.add(k);
        held.add(k);
        if (['w','a','s','d','j','k','l','u',' '].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
        held.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => held.clear());

    return {
        isDown: (k) => held.has(k.toLowerCase()),
        wasPressed: (k) => pressedThisFrame.has(k.toLowerCase()),
        endFrame: () => pressedThisFrame.clear(),
    };
})();
