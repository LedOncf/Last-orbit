// Single source of truth for ship rules (GDD). Presentation text lives in loadoutData.js.
// crewCapacity includes the defaultCrew member, who is mandatory.
// travelEnergyCost: energy spent reaching the comet. dailyScience: passive science gained at the end of each day.
export const shipsData = {
    pegaso:   { id: 'pegaso',   name: 'Pegaso-I',    crewCapacity: 2, travelEnergyCost: 2, dailyScience: 0 },
    hercules: { id: 'hercules', name: 'Hércules-IV', crewCapacity: 1, travelEnergyCost: 3, dailyScience: 0 },
    talos:    { id: 'talos',    name: 'Talos-IA',    crewCapacity: 2, travelEnergyCost: 2, dailyScience: 1, defaultCrew: 'danko' }
};
