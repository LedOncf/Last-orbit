import { endingsData } from './endingsData.js';
// Asset_Map. Each entry: { src, alt }. Paths are relative; file names with a space are percent-encoded.
// File names are the real names in assets/img/ (including the "scientificSucces" typo). No artifacts, no defeat entry.
export const assetsData = {
    crew: {
        danko: { src: 'assets/img/danko.jpeg', alt: 'Eng. Danko, deep space telemetry and propulsion specialist' },
        candy: { src: 'assets/img/candy.jpeg', alt: 'Dr. Candy, space medicine and crew psychology specialist' },
        jan: { src: 'assets/img/jan.jpeg', alt: 'Chem. Jan, astrochemistry and toxicology specialist' },
        najo: { src: 'assets/img/najo.jpeg', alt: 'Eng. Najo, orbital mechanics and EVA specialist' }
    },
    ships: {
        pegaso: { src: 'assets/img/pegasus.jpeg', alt: 'Pegaso-I, high-velocity interceptor' },
        hercules: { src: 'assets/img/hercules.jpeg', alt: 'Hércules-IV, heavy deep-space cruiser' },
        talos: { src: 'assets/img/talos.jpeg', alt: 'Talos-IA, autonomous-assisted research vessel' }
    },
    events: {
        quietDay: { src: 'assets/img/quietDay.jpeg', alt: 'A quiet day aboard the ship' },
        cabinStress: { src: 'assets/img/stress.jpeg', alt: 'Crew members arguing under stress in the cabin' },
        radiationLeak: { src: 'assets/img/radiation.jpeg', alt: 'A radiation leak inside the ship' },
        fuelLeak: { src: 'assets/img/fuelLeak.jpeg', alt: 'Fuel leaking from a damaged tank' },
        signalLoss: { src: 'assets/img/lostConnectionWithEarth.jpeg', alt: 'Communication with Earth lost' },
        magneticStorm: { src: 'assets/img/storm.jpeg', alt: 'A magnetic storm blocking the exit vector' }
    },
    endings: {
        professionalFailure: { src: 'assets/img/professional%20failure.jpeg', alt: endingsData.professionalFailure.text },
        scientificSuccess: { src: 'assets/img/scientificSucces.jpeg', alt: endingsData.scientificSuccess.text },
        historicDiscovery: { src: 'assets/img/historicDiscovery.jpeg', alt: endingsData.historicDiscovery.text }
    },
    scenes: {
        launch: { src: 'assets/img/launch.png', alt: 'The ship launching toward comet 3I/Nyx' },
        catastrophe: { src: 'assets/img/catastrophe.jpeg', alt: 'Alarms and damage as the catastrophe strikes the ship' }
    }
};
// Safe lookup: never throws; unknown kind, unknown id or a malformed entry gives null.
export function getImage(kind, id) {
    try {
        const entry = typeof kind === 'string' && typeof id === 'string'
            && Object.hasOwn(assetsData, kind) && Object.hasOwn(assetsData[kind], id)
            ? assetsData[kind][id] : null;
        return entry && typeof entry.src === 'string' && entry.src && typeof entry.alt === 'string' && entry.alt
            ? { src: entry.src, alt: entry.alt } : null;
    } catch {
        return null;
    }
}
