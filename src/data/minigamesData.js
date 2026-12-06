// Pre-survival minigames give no resource rewards, so the survival phase starts from the exact GDD numbers.
// Non-resource effects (e.g. crew mental health) are kept.
export const minigamesData = {
    1: { title: 'Debris Cleanup',     hint: 'Tap the targets before they disappear.',        reward: { resources: {} } },
    2: { title: 'Calibration',        hint: 'Tap when the needle is in the green zone.',     reward: { resources: {} } },
    3: { title: 'Unknown Signal',     hint: 'Repeat the sequence of lights.',                reward: { resources: {} } },
    4: { title: 'Asteroid Field',     hint: 'Move the ship to dodge. 3 lives.',              reward: { resources: {} } },
    5: { title: 'Docking',            hint: 'Keep the cursor on the target.',                reward: { resources: {}, crew: { mentalHealth: 15 } } }
};
