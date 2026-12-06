import { shipsData } from './shipsData.js';
import { artifactsData } from './artifactsData.js';
import { crewData } from './crewData.js';

import { getImage } from './assetsData.js';

const ui = {
    ships: [
        {
            id: 'pegaso', code: '01 // VESSEL', subtitle: 'High-Velocity Interceptor',
            description: 'Lightweight deep-space interceptor engineered for rapid orbital insertion. Consumes less Energy during transit maneuvers and allows a 2-specialist crew, but features lighter hull plating that requires careful damage control during debris or radiation hazards.',
            imagePath: getImage('ships', 'pegaso')?.src ?? '', imageAlt: getImage('ships', 'pegaso')?.alt ?? ''
        },
        {
            id: 'hercules', code: '02 // VESSEL', subtitle: 'Heavy Deep-Space Cruiser',
            description: 'Reinforced exploration cruiser built with dense radiation and micrometeoroid shielding to withstand extreme cometary environments. High mass increases Energy consumption during burns and restricts mission capacity to only 1 extra crew specialist.',
            imagePath: getImage('ships', 'hercules')?.src ?? '', imageAlt: getImage('ships', 'hercules')?.alt ?? ''
        },
        {
            id: 'talos', code: '03 // VESSEL', subtitle: 'Autonomous-Assisted Research Vessel',
            description: 'Next-generation vessel driven by an onboard tactical AI core that assists system diagnostics and stabilizes telemetry. Requires Eng. Danko assigned by default as systems liaison, leaving room for 1 additional crew specialist.',
            imagePath: getImage('ships', 'talos')?.src ?? '', imageAlt: getImage('ships', 'talos')?.alt ?? ''
        }
    ],
    artifacts: [
        {
            id: 'lynceus', code: '01 // ARTIFACT', subtitle: 'Multispectral Imaging Spectrometer',
            description: 'High-resolution optical and infrared spectrometer designed to map the surface composition and coma of interstellar object 3I/Nyx from a safe standoff orbit with low power draw and steady scientific data yield.',
            imagePath: '', imageAlt: ''
        },
        {
            id: 'phoebus', code: '02 // ARTIFACT', subtitle: 'Sublimation & Volatile Gas Analyzer',
            description: 'Active mass-spectrometry array that samples volatile gas jets erupting from 3I/Nyx as solar heating intensifies. Delivers high scientific yield, but requires close proximity to unstable outgassing plumes.',
            imagePath: '', imageAlt: ''
        },
        {
            id: 'prometheus', code: '03 // ARTIFACT', subtitle: 'Deep-Core Cryogenic Drill & Collector',
            description: "Heavy cryogenic harpoon and core sampler engineered to extract pristine subsurface interstellar ice directly from 3I/Nyx's nucleus. Provides maximum scientific discovery potential at the cost of heavy Energy demand during extraction.",
            imagePath: '', imageAlt: ''
        }
    ],
    crew: [
        {
            id: 'danko', code: '01 // SPECIALIST', subtitle: 'Deep Space Telemetry & Propulsion',
            description: 'Veteran aerospace systems engineer specialized in high-gain Deep Space Network alignment and thruster calibration. Reduces propulsion energy waste and prevents critical communication blackouts. (Assigned by default on Talos-IA).',
        },
        {
            id: 'candy', code: '02 // SPECIALIST', subtitle: 'Space Medicine & Crew Psychology',
            description: 'Flight surgeon and behavioral specialist trained for deep-space isolation crises. Stabilizes Life Support efficiency under radiation stress and mitigates crew fatigue during prolonged emergencies.',
        },
        {
            id: 'jan', code: '03 // SPECIALIST', subtitle: 'Astrochemistry & Toxicology',
            description: 'Planetary chemist expert in cometary volatiles and closed-loop cabin atmosphere scrubbing. Neutralizes toxic gas leaks from 3I/Nyx and boosts sample processing efficiency.',
        },
        {
            id: 'najo', code: '04 // SPECIALIST', subtitle: 'Orbital Mechanics & EVA Operations',
            description: 'Astrodynamics navigator and extravehicular repair specialist. Sharpens orbital intercept precision and minimizes Hull Integrity losses during emergency hull breaches.',
        }
    ]
};
// Presentation text only. Ids, names and numbers come from shipsData, artifactsData and crewData.
const merge = (source, items) => items.map(item => ({ ...source[item.id], ...item }));
export const loadoutData = {
    ships: merge(shipsData, ui.ships),
    artifacts: merge(artifactsData, ui.artifacts),
    crew: merge(Object.fromEntries(crewData.map(c => [c.id, c])), ui.crew).map(c => ({
        ...c, imagePath: getImage('crew', c.id)?.src ?? '', imageAlt: getImage('crew', c.id)?.alt ?? ''
    }))
};
