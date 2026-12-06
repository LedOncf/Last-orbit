// Match state (not to be confused with ScreenManager, which handles screens)
import { initialResources } from '../data/initialResources.js';
import { MAX_DAYS } from '../utils/constants.js';
export class GameState {
    constructor() {
        this.status = 'preparation'; // preparation | active | defeat | evaluation | complete
        this.phase = null;         // null | 'catastrophe' | 'day' | 'resolution-pending' | 'dilemma' | 'ending'
        this.day = 1;              // 1..3
        this.maxDays = MAX_DAYS;
        this.usedEventIds = [];    // Event_Pool ids already drawn this run
        this.stormDrawn = false;
        this.pendingEvent = null;  // event id awaiting a Resolution_Input
        this.endingType = null;    // set once an ending is determined
        this.resources = { ...initialResources }; // energy, lifeSupport, integrity, science
        this.ship = null;          // ship id
        this.artifact = null;      // artifact id
        this.selectedCrew = [];    // crew ids
        this.crew = [];            // CrewMember instances
        this.history = [];
    }
    addHistory(entry) { this.history.push(entry); }
}
