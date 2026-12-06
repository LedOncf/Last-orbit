// Catastrophe texts and damage table (GDD section 3, "Critical Event: The Catastrophe").
// Damage values are losses applied to the value current when the damage step runs.

export const CATASTROPHE_ALERT_TEXT = 'Just as the ship aligns toward Earth, alarms begin to blare...';

export const catastropheData = {
  lynceus: {
    emphasisPhrase: 'Survive for three days',
    scenarioText: "Upon synchronizing the spectrometer's frequency, 3I/Nyx's ionized cloud discharged an electric arc across the fuselage. Interstellar dust has clogged external intake vents and misaligned the high-gain antenna. Survive for three days to recalibrate the return vector.",
    damage: {
      pegaso: { integrity: 2, lifeSupport: 3 },
      hercules: { integrity: 1, lifeSupport: 1 },
      talos: { integrity: 1, lifeSupport: 2 }
    }
  },
  phoebus: {
    emphasisPhrase: 'Stay alive for 3 days',
    scenarioText: "The comet retaliates with a violent supersonic cryogenic ejection: a geyser of vapor, radiation, and debris slams directly into the ship's flank, damaging the auxiliary thrusters. Stay alive for 3 days while the escape engines are repaired.",
    damage: {
      pegaso: { integrity: 4, lifeSupport: 5 },
      hercules: { integrity: 2, lifeSupport: 3 },
      talos: { integrity: 3, lifeSupport: 3 }
    }
  },
  prometheus: {
    emphasisPhrase: 'hold out for 3 days',
    scenarioText: 'Upon reaching the bottom of the core, the drill struck a dense structure beneath the ice. 3I/Nyx responded with a violent quake that tore away the anchoring harpoons and unleashed an electromagnetic pulse of unknown origin... Can you hold out for 3 days until emergency ignition is ready?',
    damage: {
      pegaso: { integrity: 7, lifeSupport: 7 },
      hercules: { integrity: 4, lifeSupport: 4 },
      talos: { integrity: 6, lifeSupport: 7 }
    }
  }
};
