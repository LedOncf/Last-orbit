// Ending definitions. `visual` selects the ending screen style: terminal (defeat) | image (image-only endings).
export const endingsData = {
    defeat: {
        title: 'NO SIGNAL — GAME OVER',
        text: '',
        visual: 'terminal'
    },
    professionalFailure: {
        title: 'Professional Failure',
        text: 'The press begins to question whether giving you command of such a critical mission was a mistake. The data you recovered proved barely useful, and your work fades into obscurity.',
        visual: 'image'
    },
    scientificSuccess: {
        title: 'Scientific Success',
        text: 'You are praised by critics for proving your ability to lead an expedition of this magnitude; every major science magazine wants your exclusive report.',
        visual: 'image'
    },
    historicDiscovery: {
        title: 'Discovery of the Century',
        text: 'You proved that 3I/Nyx was not what it seemed—confirming we are not alone...',
        visual: 'image'
    }
};
