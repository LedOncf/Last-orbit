// GDD section 4 survival events: 5 Event_Pool events plus the Magnetic Storm (Final Dilemma).
// Data only: crew checks and delta application live in EventManager.
export const eventsData = {
    quietDay: {
        id: 'quietDay',
        title: 'Quiet Day',
        introText: 'The day passes smoothly; we remain on standby for the return burn.',
        isStorm: false,
        resolve: () => ({ delta: {}, text: 'The day passes smoothly; we remain on standby for the return burn.' })
    },
    cabinStress: {
        id: 'cabinStress',
        title: 'Cabin Stress Crisis',
        introText: 'Stress levels spike, and the crew begins blaming each other for the catastrophe.',
        isStorm: false,
        mitigatingCrew: 'candy',
        resolve: (crewAboard) => crewAboard.candy
            ? { delta: {}, text: 'Dr. Candy kept the situation under control before it could escalate.' }
            : { delta: { lifeSupport: -2 }, text: 'The argument escalated out of control; the tension never left the cabin.' }
    },
    radiationLeak: {
        id: 'radiationLeak',
        title: 'Radiation Leak',
        introText: 'An air filter collapses, allowing radiation to leak in. Although the bulkhead was sealed in time, one crew member fell ill.',
        isStorm: false,
        mitigatingCrew: 'jan',
        needsResolutionInput: true,
        resolveAuto: () => ({ delta: {}, text: 'Jan quickly synthesized and administered the exact dose to keep the crew member stable until return to Earth.' }),
        resolveInput: {
            success: { delta: {}, text: 'You did it—the crew member has stabilized.' },
            failure: { delta: { lifeSupport: -2 }, text: 'The incorrect dosage failed to improve their condition; they will remain isolated from the rest.' }
        }
    },
    fuelLeak: {
        id: 'fuelLeak',
        title: 'Fuel Leak',
        introText: 'The control panel gauge shows we are losing fuel from Tank 1.',
        isStorm: false,
        mitigatingCrew: 'najo',
        needsResolutionInput: true,
        resolveAuto: () => ({ delta: {}, text: 'Najo bypassed the fuel line just in time to transfer the remaining fuel into Tank 2.' }),
        resolveInput: {
            success: { delta: { energy: -1 }, text: 'Excellent, you recovered half of the fuel from the tank.' },
            failure: { delta: { energy: -2 }, text: "You couldn't complete the connection in time; we'll have to make do with the remaining tank." }
        }
    },
    signalLoss: {
        id: 'signalLoss',
        title: 'Loss of Signal with Earth',
        introText: 'Telemetry error: The high-gain antenna has lost alignment with Earth.',
        isStorm: false,
        mitigatingCrew: 'danko', // not effective on the Talos-IA ship (checked by EventManager)
        needsResolutionInput: true,
        resolveAuto: () => ({ delta: {}, text: 'Danko immediately recalibrated the array and re-established communication with Houston.' }),
        resolveInput: {
            success: { delta: {}, text: 'Excellent, we are back on radar.' },
            failure: { delta: { energy: -2 }, text: "Let's launch a micro-probe so ground control can track us again." }
        }
    },
    magneticStorm: {
        id: 'magneticStorm',
        title: 'Magnetic Storm',
        introText: 'A magnetic storm blocks our exit vector, and the main engines lack the power to burn for home while simultaneously powering the antenna to transmit our findings.',
        isStorm: true,
        options: {
            playItSafe: { delta: { science: -4, energy: 2 }, text: 'Shutting down transmissions and diverting power to the thrusters.' },
            riskIt: { delta: { science: 2, energy: -2 }, text: 'Sending a massive burst transmission of all gathered data.' }
        }
    }
};

export const EVENT_POOL_IDS = ['quietDay', 'cabinStress', 'radiationLeak', 'fuelLeak', 'signalLoss'];
export const MAGNETIC_STORM_ID = 'magneticStorm';
