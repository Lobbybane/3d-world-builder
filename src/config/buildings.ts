/**
 * Every building in the game. Names, sizes, prices and effects of the placeable ones are adapted
 * from adrianeyre/city-builder (MIT, see CREDITS.md). Money figures only matter in budget mode.
 */
export type ServiceKind = 'fire' | 'police' | 'health' | 'education';
export type BuildingGroup = 'homes' | 'shops' | 'industry' | 'power' | 'water' | ServiceKind | 'parks' | 'landmarks' | 'leisure' | 'transport';

export interface BuildingType {
  id: string;
  name: string;
  group: BuildingGroup;
  model: string;
  w: number;
  h: number;
  cost: number;
  /** Paid every month. */
  upkeep: number;
  blurb?: string;
  /** Zoned buildings only: which zone grows it, how grand it is (1 to 6), and how many live or work there. */
  zone?: 1 | 2 | 3;
  tier?: number;
  people?: number;
  /** Units supplied. */
  power?: number;
  water?: number;
  pollution?: number;
  pollutionRange?: number;
  noise?: number;
  noiseRange?: number;
  smoke?: boolean;
  nearWater?: boolean;
  service?: ServiceKind;
  /** How far it reaches along roads, and how many people it can serve. */
  range?: number;
  capacity?: number;
  landValue?: number;
  happiness?: number;
  visitors?: number;
}

const PLACED: readonly BuildingType[] = [
  { id: 'powerPlant', name: 'Coal power station', group: 'power', model: 'buildings/powerplant_l1_2x2_a', w: 2, h: 2, cost: 4000, upkeep: 150, blurb: 'Burns coal: cheap, steady power, but it pollutes', power: 400, pollution: 40, pollutionRange: 6, smoke: true },
  { id: 'dieselGenerator', name: 'Diesel generator', group: 'power', model: 'buildings/diesel_l1_1x1_a', w: 1, h: 1, cost: 900, upkeep: 50, blurb: 'A small, cheap stopgap that pollutes', power: 100, pollution: 20, pollutionRange: 4, smoke: true },
  { id: 'windTurbine', name: 'Wind turbine', group: 'power', model: 'buildings/windturbine_l1_1x1_a', w: 1, h: 1, cost: 1200, upkeep: 10, blurb: 'Clean power from a single turbine', power: 60 },
  { id: 'windFarm', name: 'Wind farm', group: 'power', model: 'buildings/windfarm_l1_3x3_a', w: 3, h: 3, cost: 5500, upkeep: 50, blurb: 'Clean power from a field of turbines', power: 320 },
  { id: 'solarFarm', name: 'Solar farm', group: 'power', model: 'buildings/solarfarm_l1_3x3_a', w: 3, h: 3, cost: 5000, upkeep: 30, blurb: 'Clean power from rows of solar panels', power: 260 },
  { id: 'gasPowerStation', name: 'Gas power station', group: 'power', model: 'buildings/gasplant_l1_3x2_a', w: 3, h: 2, cost: 9000, upkeep: 250, blurb: 'Burns gas: plenty of power, with less pollution than coal', power: 900, pollution: 30, pollutionRange: 5, smoke: true },
  { id: 'biomassPowerStation', name: 'Biomass power station', group: 'power', model: 'buildings/biomass_l1_3x3_a', w: 3, h: 3, cost: 7500, upkeep: 220, blurb: 'Burns wood pellets and crop waste; some pollution', power: 650, pollution: 30, pollutionRange: 5, smoke: true },
  { id: 'energyFromWaste', name: 'Energy-from-waste plant', group: 'power', model: 'buildings/wasteplant_l1_3x3_a', w: 3, h: 3, cost: 8000, upkeep: 180, blurb: "Burns the city's rubbish for power; some pollution", power: 500, pollution: 25, pollutionRange: 5, smoke: true },
  { id: 'geothermalPowerStation', name: 'Geothermal power station', group: 'power', model: 'buildings/geothermal_l1_3x3_a', w: 3, h: 3, cost: 11000, upkeep: 160, blurb: 'Steam from deep underground: almost clean power', power: 800, pollution: 5, pollutionRange: 3 },
  { id: 'tidalPowerStation', name: 'Tidal power station', group: 'power', model: 'buildings/tidal_l1_2x2_a', w: 2, h: 2, cost: 9500, upkeep: 120, blurb: 'Clean power from the tide; must be beside water', power: 600, nearWater: true },
  { id: 'hydroelectricPowerStation', name: 'Hydroelectric power station', group: 'power', model: 'buildings/hydro_l1_3x2_a', w: 3, h: 2, cost: 12000, upkeep: 140, blurb: 'Clean power from flowing water; must be beside water', power: 1000, nearWater: true },
  { id: 'solarTower', name: 'Solar power tower', group: 'power', model: 'buildings/solartower_l1_4x4_a', w: 4, h: 4, cost: 15000, upkeep: 180, blurb: 'Mirrors focus the sun on a tower: clean power', power: 900 },
  { id: 'nuclearPowerStation', name: 'Nuclear power station', group: 'power', model: 'buildings/nuclear_l1_4x4_a', w: 4, h: 4, cost: 35000, upkeep: 900, blurb: 'Huge, clean, dear power; needs cooling water beside it', power: 3000, nearWater: true },
  { id: 'fusionReactor', name: 'Fusion reactor', group: 'power', model: 'buildings/fusion_l1_5x5_a', w: 5, h: 5, cost: 90000, upkeep: 2200, blurb: 'The most power of all, and the dearest', power: 8000 },
  { id: 'waterPump', name: 'Water pump', group: 'water', model: 'buildings/pump_l1_1x1_a', w: 1, h: 1, cost: 800, upkeep: 40, blurb: 'A pump house that draws from the river, lake or sea beside it', water: 300, nearWater: true },
  { id: 'windPump', name: 'Wind pump', group: 'water', model: 'buildings/windpump_l1_1x1_a', w: 1, h: 1, cost: 450, upkeep: 6, blurb: 'The wind lifts water from a well: tiny, cheap, goes anywhere', water: 70 },
  { id: 'rainwaterTanks', name: 'Rainwater harvesting tanks', group: 'water', model: 'buildings/raintanks_l1_2x2_a', w: 2, h: 2, cost: 700, upkeep: 10, blurb: 'Catches and stores rain: goes anywhere', water: 110 },
  { id: 'boreholePump', name: 'Borehole pump', group: 'water', model: 'buildings/borehole_l1_1x1_a', w: 1, h: 1, cost: 900, upkeep: 25, blurb: 'Pumps groundwater from a deep well: goes anywhere', water: 150 },
  { id: 'waterTower', name: 'Water tower', group: 'water', model: 'buildings/watertower_l1_1x1_a', w: 1, h: 1, cost: 1400, upkeep: 30, blurb: 'A well and a raised tank that keeps the pressure up: goes anywhere', water: 220 },
  { id: 'intakeTower', name: 'Reservoir intake', group: 'water', model: 'buildings/intaketower_l1_1x1_a', w: 1, h: 1, cost: 1300, upkeep: 45, blurb: 'An intake tower that draws from the water beside it', water: 450, nearWater: true },
  { id: 'pumpingStation', name: 'Victorian pumping station', group: 'water', model: 'buildings/pumpingstation_l1_2x2_a', w: 2, h: 2, cost: 3500, upkeep: 90, blurb: 'A grand engine house that draws from the water beside it', water: 1000, nearWater: true },
  { id: 'desalinationPlant', name: 'Desalination plant', group: 'water', model: 'buildings/desalination_l1_3x2_a', w: 3, h: 2, cost: 9000, upkeep: 260, blurb: 'Makes fresh water from the sea or lake beside it', water: 1800, nearWater: true },
  { id: 'treatmentWorks', name: 'Water treatment works', group: 'water', model: 'buildings/treatmentworks_l1_3x3_a', w: 3, h: 3, cost: 8000, upkeep: 200, blurb: 'Cleans river water for a whole city', water: 2500, nearWater: true },
  { id: 'fireStation', name: 'Fire station', group: 'fire', model: 'buildings/firestation_l1_2x2_a', w: 2, h: 2, cost: 2500, upkeep: 120, service: 'fire', range: 16, capacity: 4000 },
  { id: 'policeStation', name: 'Police station', group: 'police', model: 'buildings/policestation_l1_2x2_a', w: 2, h: 2, cost: 2500, upkeep: 120, service: 'police', range: 16, capacity: 3000 },
  { id: 'clinic', name: 'Clinic', group: 'health', model: 'buildings/clinic_l1_2x2_a', w: 2, h: 2, cost: 1200, upkeep: 60, service: 'health', range: 10, capacity: 800 },
  { id: 'hospital', name: 'Hospital', group: 'health', model: 'buildings/hospital_l1_4x4_a', w: 4, h: 4, cost: 8000, upkeep: 400, service: 'health', range: 24, capacity: 5000 },
  { id: 'school', name: 'School', group: 'education', model: 'buildings/school_l1_3x3_a', w: 3, h: 3, cost: 4000, upkeep: 200, service: 'education', range: 18, capacity: 2000 },
  { id: 'fireHeadquarters', name: 'Fire headquarters', group: 'fire', model: 'buildings/firehq_l1_3x3_a', w: 3, h: 3, cost: 9000, upkeep: 380, service: 'fire', range: 26, capacity: 10000 },
  { id: 'firePost', name: 'Fire post', group: 'fire', model: 'buildings/firepost_l1_1x2_a', w: 1, h: 2, cost: 900, upkeep: 45, service: 'fire', range: 9, capacity: 1200 },
  { id: 'policeHeadquarters', name: 'Police headquarters', group: 'police', model: 'buildings/policehq_l1_3x3_a', w: 3, h: 3, cost: 9000, upkeep: 380, service: 'police', range: 26, capacity: 9000 },
  { id: 'policeBox', name: 'Police box', group: 'police', model: 'buildings/policebox_l1_1x1_a', w: 1, h: 1, cost: 400, upkeep: 20, service: 'police', range: 6, capacity: 500 },
  { id: 'courthouse', name: 'Courthouse', group: 'police', model: 'buildings/courthouse_l1_3x2_a', w: 3, h: 2, cost: 7000, upkeep: 260, service: 'police', range: 20, capacity: 6000 },
  { id: 'prison', name: 'Prison', group: 'police', model: 'buildings/prison_l1_4x4_a', w: 4, h: 4, cost: 15000, upkeep: 600, service: 'police', range: 30, capacity: 12000 },
  { id: 'ambulanceStation', name: 'Ambulance station', group: 'health', model: 'buildings/ambulance_l1_2x2_a', w: 2, h: 2, cost: 3000, upkeep: 140, service: 'health', range: 18, capacity: 3000 },
  { id: 'careHome', name: 'Care home', group: 'health', model: 'buildings/carehome_l1_3x2_a', w: 3, h: 2, cost: 2500, upkeep: 110, service: 'health', range: 8, capacity: 1500 },
  { id: 'pharmacy', name: 'Pharmacy', group: 'health', model: 'buildings/pharmacy_l1_1x1_a', w: 1, h: 1, cost: 500, upkeep: 25, service: 'health', range: 6, capacity: 400 },
  { id: 'library', name: 'Library', group: 'education', model: 'buildings/library_l1_2x2_a', w: 2, h: 2, cost: 2200, upkeep: 90, service: 'education', range: 14, capacity: 1500 },
  { id: 'nursery', name: 'Nursery', group: 'education', model: 'buildings/nursery_l1_2x1_a', w: 2, h: 1, cost: 1000, upkeep: 45, service: 'education', range: 8, capacity: 600 },
  { id: 'college', name: 'College', group: 'education', model: 'buildings/college_l1_3x3_a', w: 3, h: 3, cost: 7000, upkeep: 300, service: 'education', range: 22, capacity: 3500 },
  { id: 'university', name: 'University', group: 'education', model: 'buildings/university_l1_5x5_a', w: 5, h: 5, cost: 20000, upkeep: 700, service: 'education', range: 34, capacity: 9000 },
  { id: 'fireTrainingGround', name: 'Fire training ground', group: 'fire', model: 'buildings/firetraining_l1_3x3_a', w: 3, h: 3, cost: 6500, upkeep: 280, service: 'fire', range: 20, capacity: 7000 },
  { id: 'fireWatchtower', name: 'Fire lookout tower', group: 'fire', model: 'buildings/firewatch_l1_1x1_a', w: 1, h: 1, cost: 500, upkeep: 20, service: 'fire', range: 7, capacity: 600 },
  { id: 'mountedPolice', name: 'Mounted police stables', group: 'police', model: 'buildings/mountedpolice_l1_3x2_a', w: 3, h: 2, cost: 6000, upkeep: 240, service: 'police', range: 20, capacity: 5000 },
  { id: 'policeTrainingCollege', name: 'Police training college', group: 'police', model: 'buildings/policecollege_l1_3x3_a', w: 3, h: 3, cost: 8500, upkeep: 340, service: 'police', range: 24, capacity: 8000 },
  { id: 'dentalSurgery', name: 'Dental surgery', group: 'health', model: 'buildings/dentist_l1_1x1_a', w: 1, h: 1, cost: 700, upkeep: 30, service: 'health', range: 7, capacity: 500 },
  { id: 'childrensHospital', name: "Children's hospital", group: 'health', model: 'buildings/childrenshospital_l1_3x3_a', w: 3, h: 3, cost: 7000, upkeep: 320, service: 'health', range: 20, capacity: 4000 },
  { id: 'airAmbulanceBase', name: 'Air ambulance base', group: 'health', model: 'buildings/airambulance_l1_2x2_a', w: 2, h: 2, cost: 9500, upkeep: 420, service: 'health', range: 30, capacity: 3000 },
  { id: 'secondarySchool', name: 'Secondary school', group: 'education', model: 'buildings/secondaryschool_l1_4x3_a', w: 4, h: 3, cost: 6000, upkeep: 280, service: 'education', range: 22, capacity: 3000 },
  { id: 'artSchool', name: 'Art school', group: 'education', model: 'buildings/artschool_l1_2x2_a', w: 2, h: 2, cost: 2500, upkeep: 110, service: 'education', range: 12, capacity: 900 },
  { id: 'researchInstitute', name: 'Research institute', group: 'education', model: 'buildings/research_l1_3x3_a', w: 3, h: 3, cost: 14000, upkeep: 520, service: 'education', range: 28, capacity: 6000 },
  { id: 'conservatoire', name: 'Music conservatoire', group: 'education', model: 'buildings/conservatoire_l1_3x2_a', w: 3, h: 2, cost: 5500, upkeep: 220, service: 'education', range: 16, capacity: 1500 },
  { id: 'smallPark', name: 'Small park', group: 'parks', model: 'buildings/smallpark_l1_1x1_a', w: 1, h: 1, cost: 150, upkeep: 5, range: 4, landValue: 12, happiness: 6 },
  { id: 'plaza', name: 'Plaza', group: 'parks', model: 'buildings/plaza_l1_2x2_a', w: 2, h: 2, cost: 600, upkeep: 15, range: 6, landValue: 18, happiness: 8 },
  { id: 'largePark', name: 'Large park', group: 'parks', model: 'buildings/largepark_l1_3x3_a', w: 3, h: 3, cost: 1500, upkeep: 35, range: 9, landValue: 25, happiness: 12 },
  { id: 'monument', name: 'Monument', group: 'landmarks', model: 'buildings/monument_l1_2x2_a', w: 2, h: 2, cost: 5000, upkeep: 60, range: 12, landValue: 30, happiness: 10 },
  { id: 'clockTower', name: 'Clock tower', group: 'landmarks', model: 'buildings/clocktower_l1_2x2_a', w: 2, h: 2, cost: 12000, upkeep: 120, range: 16, landValue: 40, happiness: 12 },
  { id: 'observationWheel', name: 'Observation wheel', group: 'landmarks', model: 'buildings/observationwheel_l1_4x4_a', w: 4, h: 4, cost: 30000, upkeep: 300, range: 22, landValue: 50, happiness: 18 },
  { id: 'playground', name: 'Playground', group: 'parks', model: 'buildings/playground_l1_1x1_a', w: 1, h: 1, cost: 250, upkeep: 8, range: 4, landValue: 10, happiness: 8 },
  { id: 'picnicArea', name: 'Picnic area', group: 'parks', model: 'buildings/picnic_l1_1x1_a', w: 1, h: 1, cost: 200, upkeep: 6, range: 4, landValue: 10, happiness: 6 },
  { id: 'communityGarden', name: 'Community garden', group: 'parks', model: 'buildings/communitygarden_l1_1x1_a', w: 1, h: 1, cost: 180, upkeep: 5, range: 4, landValue: 8, happiness: 7 },
  { id: 'splashPad', name: 'Splash pad', group: 'parks', model: 'buildings/splashpad_l1_1x1_a', w: 1, h: 1, cost: 350, upkeep: 12, range: 4, landValue: 10, happiness: 8 },
  { id: 'basketballCourt', name: 'Basketball court', group: 'parks', model: 'buildings/basketball_l1_1x2_a', w: 1, h: 2, cost: 400, upkeep: 12, range: 5, landValue: 10, happiness: 8 },
  { id: 'allotments', name: 'Allotments', group: 'parks', model: 'buildings/allotments_l1_2x2_a', w: 2, h: 2, cost: 500, upkeep: 10, range: 6, landValue: 12, happiness: 9 },
  { id: 'skatePark', name: 'Skate park', group: 'parks', model: 'buildings/skatepark_l1_2x2_a', w: 2, h: 2, cost: 900, upkeep: 20, range: 6, landValue: 10, happiness: 10 },
  { id: 'tennisCourts', name: 'Tennis courts', group: 'parks', model: 'buildings/tennis_l1_2x2_a', w: 2, h: 2, cost: 900, upkeep: 22, range: 6, landValue: 16, happiness: 9 },
  { id: 'bowlingGreen', name: 'Bowling green', group: 'parks', model: 'buildings/bowlinggreen_l1_2x2_a', w: 2, h: 2, cost: 800, upkeep: 20, range: 6, landValue: 18, happiness: 8 },
  { id: 'duckPond', name: 'Duck pond', group: 'parks', model: 'buildings/duckpond_l1_2x2_a', w: 2, h: 2, cost: 700, upkeep: 15, range: 7, landValue: 20, happiness: 10 },
  { id: 'roseGarden', name: 'Rose garden', group: 'parks', model: 'buildings/rosegarden_l1_2x2_a', w: 2, h: 2, cost: 900, upkeep: 22, range: 7, landValue: 22, happiness: 10 },
  { id: 'bandstand', name: 'Bandstand', group: 'parks', model: 'buildings/bandstand_l1_2x2_a', w: 2, h: 2, cost: 1000, upkeep: 25, range: 7, landValue: 18, happiness: 11 },
  { id: 'wildflowerMeadow', name: 'Wildflower meadow', group: 'parks', model: 'buildings/meadow_l1_2x2_a', w: 2, h: 2, cost: 400, upkeep: 8, range: 6, landValue: 14, happiness: 8 },
  { id: 'dogPark', name: 'Dog park', group: 'parks', model: 'buildings/dogpark_l1_2x2_a', w: 2, h: 2, cost: 600, upkeep: 14, range: 6, landValue: 12, happiness: 9 },
  { id: 'rockGarden', name: 'Rock garden', group: 'parks', model: 'buildings/rockgarden_l1_2x2_a', w: 2, h: 2, cost: 1100, upkeep: 22, range: 7, landValue: 22, happiness: 9 },
  { id: 'hedgeMaze', name: 'Hedge maze', group: 'parks', model: 'buildings/hedgemaze_l1_3x3_a', w: 3, h: 3, cost: 2000, upkeep: 45, range: 9, landValue: 24, happiness: 13 },
  { id: 'townHall', name: 'Town hall', group: 'landmarks', model: 'buildings/townhall_l1_3x3_a', w: 3, h: 3, cost: 15000, upkeep: 150, range: 18, landValue: 45, happiness: 12 },
  { id: 'cathedral', name: 'Cathedral', group: 'landmarks', model: 'buildings/cathedral_l1_3x4_a', w: 3, h: 4, cost: 35000, upkeep: 320, range: 22, landValue: 50, happiness: 16 },
  { id: 'parishChurch', name: 'Parish church', group: 'landmarks', model: 'buildings/church_l1_2x2_a', w: 2, h: 2, cost: 4000, upkeep: 45, range: 12, landValue: 28, happiness: 10 },
  { id: 'castleKeep', name: 'Castle keep', group: 'landmarks', model: 'buildings/castle_l1_4x4_a', w: 4, h: 4, cost: 28000, upkeep: 260, range: 22, landValue: 48, happiness: 18 },
  { id: 'windmill', name: 'Windmill', group: 'landmarks', model: 'buildings/windmill_l1_2x2_a', w: 2, h: 2, cost: 3500, upkeep: 35, range: 10, landValue: 26, happiness: 10 },
  { id: 'lighthouse', name: 'Lighthouse', group: 'landmarks', model: 'buildings/lighthouse_l1_1x1_a', w: 1, h: 1, cost: 4500, upkeep: 40, range: 12, landValue: 30, happiness: 10 },
  { id: 'pagoda', name: 'Pagoda', group: 'landmarks', model: 'buildings/pagoda_l1_2x2_a', w: 2, h: 2, cost: 9000, upkeep: 90, range: 14, landValue: 34, happiness: 12 },
  { id: 'memorialArch', name: 'Memorial arch', group: 'landmarks', model: 'buildings/arch_l1_2x2_a', w: 2, h: 2, cost: 11000, upkeep: 100, range: 14, landValue: 36, happiness: 11 },
  { id: 'broadcastTower', name: 'Broadcast tower', group: 'landmarks', model: 'buildings/broadcasttower_l1_2x2_a', w: 2, h: 2, cost: 32000, upkeep: 330, range: 24, landValue: 40, happiness: 12 },
  { id: 'observatory', name: 'Observatory', group: 'landmarks', model: 'buildings/observatory_l1_2x2_a', w: 2, h: 2, cost: 12000, upkeep: 120, range: 14, landValue: 35, happiness: 12 },
  { id: 'palmHouse', name: 'Palm house', group: 'landmarks', model: 'buildings/palmhouse_l1_3x2_a', w: 3, h: 2, cost: 10000, upkeep: 110, range: 14, landValue: 34, happiness: 15 },
  { id: 'fountain', name: 'Fountain', group: 'parks', model: 'buildings/fountain_l1_1x1_a', w: 1, h: 1, cost: 300, upkeep: 8, range: 5, landValue: 14, happiness: 7 },
  { id: 'japaneseGarden', name: 'Japanese garden', group: 'parks', model: 'buildings/japanesegarden_l1_3x3_a', w: 3, h: 3, cost: 2200, upkeep: 45, range: 9, landValue: 26, happiness: 14 },
  { id: 'sculptureGarden', name: 'Sculpture garden', group: 'parks', model: 'buildings/sculpturegarden_l1_2x2_a', w: 2, h: 2, cost: 1100, upkeep: 25, range: 7, landValue: 20, happiness: 10 },
  { id: 'boatingLake', name: 'Boating lake', group: 'parks', model: 'buildings/boatinglake_l1_3x3_a', w: 3, h: 3, cost: 2000, upkeep: 40, range: 9, landValue: 24, happiness: 14 },
  { id: 'miniGolf', name: 'Crazy golf', group: 'parks', model: 'buildings/minigolf_l1_2x2_a', w: 2, h: 2, cost: 900, upkeep: 22, range: 6, landValue: 14, happiness: 11 },
  { id: 'outdoorGym', name: 'Outdoor gym', group: 'parks', model: 'buildings/outdoorgym_l1_1x1_a', w: 1, h: 1, cost: 250, upkeep: 6, range: 4, landValue: 10, happiness: 8 },
  { id: 'adventurePlayground', name: 'Adventure playground', group: 'parks', model: 'buildings/adventureplay_l1_2x2_a', w: 2, h: 2, cost: 800, upkeep: 20, range: 6, landValue: 14, happiness: 12 },
  { id: 'orchard', name: 'Orchard', group: 'parks', model: 'buildings/orchard_l1_2x2_a', w: 2, h: 2, cost: 500, upkeep: 10, range: 6, landValue: 16, happiness: 8 },
  { id: 'cityFarm', name: 'City farm', group: 'parks', model: 'buildings/cityfarm_l1_3x3_a', w: 3, h: 3, cost: 1800, upkeep: 40, range: 8, landValue: 18, happiness: 14 },
  { id: 'arboretum', name: 'Arboretum', group: 'parks', model: 'buildings/arboretum_l1_3x3_a', w: 3, h: 3, cost: 2400, upkeep: 40, range: 10, landValue: 28, happiness: 12 },
  { id: 'bmxTrack', name: 'BMX track', group: 'parks', model: 'buildings/bmx_l1_2x3_a', w: 2, h: 3, cost: 900, upkeep: 18, range: 6, landValue: 10, happiness: 10 },
  { id: 'butterflyHouse', name: 'Butterfly house', group: 'parks', model: 'buildings/butterflyhouse_l1_2x2_a', w: 2, h: 2, cost: 1500, upkeep: 35, range: 7, landValue: 20, happiness: 12 },
  { id: 'victoryColumn', name: 'Victory column', group: 'landmarks', model: 'buildings/column_l1_2x2_a', w: 2, h: 2, cost: 9500, upkeep: 90, range: 14, landValue: 34, happiness: 11 },
  { id: 'obelisk', name: 'Obelisk', group: 'landmarks', model: 'buildings/obelisk_l1_1x1_a', w: 1, h: 1, cost: 3000, upkeep: 25, range: 10, landValue: 24, happiness: 8 },
  { id: 'abbeyRuins', name: 'Abbey ruins', group: 'landmarks', model: 'buildings/abbeyruins_l1_3x3_a', w: 3, h: 3, cost: 7000, upkeep: 50, range: 14, landValue: 32, happiness: 14 },
  { id: 'stoneCircle', name: 'Stone circle', group: 'landmarks', model: 'buildings/stonecircle_l1_3x3_a', w: 3, h: 3, cost: 4000, upkeep: 20, range: 12, landValue: 26, happiness: 12 },
  { id: 'marketCross', name: 'Market cross', group: 'landmarks', model: 'buildings/marketcross_l1_1x1_a', w: 1, h: 1, cost: 2500, upkeep: 20, range: 8, landValue: 22, happiness: 8 },
  { id: 'observationTower', name: 'Observation tower', group: 'landmarks', model: 'buildings/obstower_l1_2x2_a', w: 2, h: 2, cost: 28000, upkeep: 300, range: 20, landValue: 40, happiness: 14 },
  { id: 'mosque', name: 'Mosque', group: 'landmarks', model: 'buildings/mosque_l1_3x3_a', w: 3, h: 3, cost: 14000, upkeep: 130, range: 16, landValue: 36, happiness: 14 },
  { id: 'synagogue', name: 'Synagogue', group: 'landmarks', model: 'buildings/synagogue_l1_2x2_a', w: 2, h: 2, cost: 8000, upkeep: 80, range: 12, landValue: 30, happiness: 12 },
  { id: 'hinduTemple', name: 'Hindu temple', group: 'landmarks', model: 'buildings/mandir_l1_3x3_a', w: 3, h: 3, cost: 14000, upkeep: 130, range: 16, landValue: 36, happiness: 14 },
  { id: 'biodome', name: 'Biodome', group: 'landmarks', model: 'buildings/biodome_l1_4x4_a', w: 4, h: 4, cost: 30000, upkeep: 320, range: 20, landValue: 42, happiness: 18 },
  { id: 'statelyHome', name: 'Stately home', group: 'landmarks', model: 'buildings/statelyhome_l1_4x3_a', w: 4, h: 3, cost: 22000, upkeep: 200, range: 18, landValue: 40, happiness: 14 },
  { id: 'amphitheatre', name: 'Amphitheatre ruins', group: 'landmarks', model: 'buildings/amphitheatre_l1_4x4_a', w: 4, h: 4, cost: 15000, upkeep: 90, range: 16, landValue: 34, happiness: 15 },
  { id: 'footballStadium', name: 'Football stadium', group: 'leisure', model: 'buildings/stadium_l1_8x10_a', w: 8, h: 10, cost: 30000, upkeep: 600, range: 20, landValue: 30, happiness: 20, noise: 45, noiseRange: 10, visitors: 60 },
  { id: 'iceRink', name: 'Ice rink', group: 'leisure', model: 'buildings/icerink_l1_5x6_a', w: 5, h: 6, cost: 12000, upkeep: 250, range: 12, landValue: 18, happiness: 12, noise: 15, noiseRange: 5, visitors: 25 },
  { id: 'cinema', name: 'Cinema', group: 'leisure', model: 'buildings/cinema_l1_2x2_a', w: 2, h: 2, cost: 6000, upkeep: 140, range: 10, landValue: 14, happiness: 10, noise: 10, noiseRange: 4, visitors: 20 },
  { id: 'theatre', name: 'Theatre', group: 'leisure', model: 'buildings/theatre_l1_3x2_a', w: 3, h: 2, cost: 10000, upkeep: 200, range: 12, landValue: 20, happiness: 12, noise: 8, noiseRange: 4, visitors: 22 },
  { id: 'concertHall', name: 'Concert hall', group: 'leisure', model: 'buildings/concerthall_l1_3x3_a', w: 3, h: 3, cost: 22000, upkeep: 380, range: 16, landValue: 28, happiness: 15, noise: 14, noiseRange: 5, visitors: 30 },
  { id: 'museum', name: 'Museum', group: 'leisure', model: 'buildings/museum_l1_3x3_a', w: 3, h: 3, cost: 16000, upkeep: 280, range: 16, landValue: 28, happiness: 14, noise: 4, noiseRange: 3, visitors: 25 },
  { id: 'artGallery', name: 'Art gallery', group: 'leisure', model: 'buildings/gallery_l1_2x2_a', w: 2, h: 2, cost: 7000, upkeep: 130, range: 12, landValue: 22, happiness: 10, noise: 3, noiseRange: 2, visitors: 15 },
  { id: 'aquarium', name: 'Aquarium', group: 'leisure', model: 'buildings/aquarium_l1_3x3_a', w: 3, h: 3, cost: 24000, upkeep: 420, range: 16, landValue: 24, happiness: 16, noise: 10, noiseRange: 5, visitors: 35 },
  { id: 'zoo', name: 'Zoo', group: 'leisure', model: 'buildings/zoo_l1_5x5_a', w: 5, h: 5, cost: 32000, upkeep: 600, range: 20, landValue: 26, happiness: 20, noise: 22, noiseRange: 8, visitors: 50 },
  { id: 'lido', name: 'Lido', group: 'leisure', model: 'buildings/lido_l1_3x3_a', w: 3, h: 3, cost: 9000, upkeep: 200, range: 12, landValue: 16, happiness: 14, noise: 16, noiseRange: 5, visitors: 25 },
  { id: 'bowlingAlley', name: 'Bowling alley', group: 'leisure', model: 'buildings/bowlingalley_l1_2x2_a', w: 2, h: 2, cost: 5000, upkeep: 110, range: 8, landValue: 8, happiness: 9, noise: 14, noiseRange: 4, visitors: 18 },
  { id: 'funfair', name: 'Funfair', group: 'leisure', model: 'buildings/funfair_l1_4x4_a', w: 4, h: 4, cost: 20000, upkeep: 420, range: 16, landValue: 14, happiness: 18, noise: 35, noiseRange: 9, visitors: 45 },
  { id: 'sportsCentre', name: 'Sports centre', group: 'leisure', model: 'buildings/sportscentre_l1_3x3_a', w: 3, h: 3, cost: 7000, upkeep: 160, range: 12, landValue: 14, happiness: 12, noise: 10, noiseRange: 4, visitors: 25 },
  { id: 'velodrome', name: 'Velodrome', group: 'leisure', model: 'buildings/velodrome_l1_5x4_a', w: 5, h: 4, cost: 22000, upkeep: 420, range: 16, landValue: 20, happiness: 14, noise: 20, noiseRange: 6, visitors: 40 },
  { id: 'racecourse', name: 'Racecourse', group: 'leisure', model: 'buildings/racecourse_l1_8x6_a', w: 8, h: 6, cost: 38000, upkeep: 700, range: 22, landValue: 28, happiness: 20, noise: 40, noiseRange: 10, visitors: 70 },
  { id: 'golfCourse', name: 'Golf course', group: 'leisure', model: 'buildings/golf_l1_6x6_a', w: 6, h: 6, cost: 20000, upkeep: 380, range: 18, landValue: 36, happiness: 14, noise: 4, noiseRange: 3, visitors: 30 },
  { id: 'arcade', name: 'Amusement arcade', group: 'leisure', model: 'buildings/arcade_l1_2x1_a', w: 2, h: 1, cost: 2500, upkeep: 60, range: 8, landValue: 6, happiness: 8, noise: 18, noiseRange: 4, visitors: 15 },
  { id: 'casino', name: 'Casino', group: 'leisure', model: 'buildings/casino_l1_3x3_a', w: 3, h: 3, cost: 26000, upkeep: 360, range: 14, landValue: 18, happiness: 12, noise: 25, noiseRange: 6, visitors: 45 },
  { id: 'nightclub', name: 'Nightclub', group: 'leisure', model: 'buildings/nightclub_l1_2x2_a', w: 2, h: 2, cost: 6000, upkeep: 140, range: 8, landValue: 6, happiness: 12, noise: 22, noiseRange: 5, visitors: 25 },
  { id: 'planetarium', name: 'Planetarium', group: 'leisure', model: 'buildings/planetarium_l1_3x3_a', w: 3, h: 3, cost: 14000, upkeep: 250, range: 14, landValue: 24, happiness: 12, noise: 4, noiseRange: 3, visitors: 20 },
  { id: 'scienceCentre', name: 'Science centre', group: 'leisure', model: 'buildings/sciencecentre_l1_4x3_a', w: 4, h: 3, cost: 18000, upkeep: 320, range: 16, landValue: 26, happiness: 14, noise: 8, noiseRange: 4, visitors: 30 },
  { id: 'operaHouse', name: 'Opera house', group: 'leisure', model: 'buildings/operahouse_l1_4x4_a', w: 4, h: 4, cost: 34000, upkeep: 560, range: 20, landValue: 34, happiness: 18, noise: 20, noiseRange: 6, visitors: 45 },
  { id: 'waterPark', name: 'Water park', group: 'leisure', model: 'buildings/waterpark_l1_5x5_a', w: 5, h: 5, cost: 26000, upkeep: 480, range: 16, landValue: 18, happiness: 20, noise: 35, noiseRange: 8, visitors: 50 },
  { id: 'climbingCentre', name: 'Climbing centre', group: 'leisure', model: 'buildings/climbing_l1_2x2_a', w: 2, h: 2, cost: 4500, upkeep: 100, range: 10, landValue: 10, happiness: 9, noise: 8, noiseRange: 3, visitors: 15 },
  { id: 'cricketGround', name: 'Cricket ground', group: 'leisure', model: 'buildings/cricket_l1_6x6_a', w: 6, h: 6, cost: 22000, upkeep: 400, range: 18, landValue: 24, happiness: 16, noise: 25, noiseRange: 8, visitors: 45 },
  { id: 'goKartTrack', name: 'Go-kart track', group: 'leisure', model: 'buildings/gokart_l1_4x4_a', w: 4, h: 4, cost: 12000, upkeep: 240, range: 12, landValue: 8, happiness: 14, noise: 28, noiseRange: 7, visitors: 35 },
  { id: 'circusTent', name: 'Circus big top', group: 'leisure', model: 'buildings/circus_l1_3x3_a', w: 3, h: 3, cost: 8000, upkeep: 180, range: 12, landValue: 10, happiness: 14, noise: 30, noiseRange: 7, visitors: 35 },
  { id: 'tankMuseum', name: 'Tank museum', group: 'leisure', model: 'buildings/tankmuseum_l1_5x4_a', w: 5, h: 4, cost: 32000, upkeep: 560, range: 20, landValue: 30, happiness: 18, noise: 30, noiseRange: 8, visitors: 60 },
  { id: 'rocketPad', name: 'Rocket pad', group: 'leisure', model: 'buildings/rocketpad_l1_4x4_a', w: 4, h: 4, cost: 45000, upkeep: 800, range: 20, landValue: 26, happiness: 20, noise: 45, noiseRange: 12, visitors: 50 },
  { id: 'balloonField', name: 'Balloon field', group: 'leisure', model: 'buildings/balloonfield_l1_4x4_a', w: 4, h: 4, cost: 18000, upkeep: 320, range: 16, landValue: 24, happiness: 16, noise: 8, noiseRange: 4, visitors: 35 },
  { id: 'watersportsLake', name: 'Watersports lake', group: 'leisure', model: 'buildings/watersports_l1_4x4_a', w: 4, h: 4, cost: 24000, upkeep: 420, range: 18, landValue: 30, happiness: 18, noise: 22, noiseRange: 8, visitors: 40 },
  { id: 'dodgems', name: 'Dodgems', group: 'leisure', model: 'buildings/dodgems_l1_3x2_a', w: 3, h: 2, cost: 9000, upkeep: 160, range: 12, landValue: 10, happiness: 12, noise: 20, noiseRange: 6, visitors: 25 },
  { id: 'motocross', name: 'Motocross track', group: 'leisure', model: 'buildings/motocross_l1_5x4_a', w: 5, h: 4, cost: 20000, upkeep: 360, range: 16, landValue: 18, happiness: 14, noise: 30, noiseRange: 12, visitors: 40 },
  { id: 'miniatureRailway', name: 'Miniature railway', group: 'leisure', model: 'buildings/minirailway_l1_4x4_a', w: 4, h: 4, cost: 14000, upkeep: 240, range: 14, landValue: 22, happiness: 14, noise: 8, noiseRange: 4, visitors: 30 },
  { id: 'zipWire', name: 'Zip wire', group: 'leisure', model: 'buildings/zipwire_l1_4x2_a', w: 4, h: 2, cost: 11000, upkeep: 200, range: 12, landValue: 14, happiness: 12, noise: 10, noiseRange: 5, visitors: 25 },
  { id: 'aerodrome', name: 'Aerodrome', group: 'leisure', model: 'buildings/aerodrome_l1_6x3_a', w: 6, h: 3, cost: 30000, upkeep: 520, range: 18, landValue: 12, happiness: 16, noise: 40, noiseRange: 14, visitors: 45 },
  { id: 'monsterTruckArena', name: 'Monster truck arena', group: 'leisure', model: 'buildings/monsterarena_l1_5x4_a', w: 5, h: 4, cost: 26000, upkeep: 460, range: 18, landValue: 20, happiness: 18, noise: 32, noiseRange: 12, visitors: 65 },
  { id: 'station', name: 'Station', group: 'transport', model: 'buildings/station_l1_1x1_x', w: 1, h: 1, cost: 3000, upkeep: 80, capacity: 1500 },
  { id: 'busStop', name: 'Bus stop', group: 'transport', model: 'buildings/busstop_l1_1x1_a', w: 1, h: 1, cost: 400, upkeep: 15, capacity: 600 },
  { id: 'airport', name: 'Airport', group: 'transport', model: 'buildings/airport_l1_6x10_a', w: 6, h: 10, cost: 80000, upkeep: 1500, noise: 70, noiseRange: 16 },
];

interface Grown {
  id: string;
  name: string;
  zone: 1 | 2 | 3;
  size: 1 | 2 | 3;
  tier: number;
  people: number;
  model: string;
}

/** Buildings that grow on zoned land, and can also be placed by hand. */
const GROWN: readonly Grown[] = [
  { id: 'house11a', name: 'Cottage', zone: 1, size: 1, tier: 1, people: 4, model: 'buildings/house_l1_1x1_a' },
  { id: 'house11b', name: 'Bungalow', zone: 1, size: 1, tier: 1, people: 4, model: 'buildings/house_l1_1x1_b' },
  { id: 'house21a', name: 'Brick house', zone: 1, size: 1, tier: 2, people: 6, model: 'buildings/house_l2_1x1_a' },
  { id: 'house31a', name: 'Townhouse', zone: 1, size: 1, tier: 3, people: 9, model: 'buildings/house_l3_1x1_a' },
  { id: 'flats11a', name: 'Brick flats', zone: 1, size: 1, tier: 4, people: 16, model: 'buildings/flats_l1_1x1_a' },
  { id: 'flats21a', name: 'Corner flats', zone: 1, size: 1, tier: 5, people: 24, model: 'buildings/flats_l2_1x1_a' },
  { id: 'flats31a', name: 'Slim tower', zone: 1, size: 1, tier: 6, people: 34, model: 'buildings/flats_l3_1x1_a' },
  { id: 'house12a', name: 'Family house', zone: 1, size: 2, tier: 1, people: 15, model: 'buildings/house_l1_2x2_a' },
  { id: 'house22a', name: 'Villa', zone: 1, size: 2, tier: 2, people: 22, model: 'buildings/house_l2_2x2_a' },
  { id: 'house32a', name: 'Grand villa', zone: 1, size: 2, tier: 3, people: 33, model: 'buildings/house_l3_2x2_a' },
  { id: 'flats12a', name: 'Balcony flats', zone: 1, size: 2, tier: 4, people: 59, model: 'buildings/flats_l1_2x2_a' },
  { id: 'flats22a', name: 'High-rise flats', zone: 1, size: 2, tier: 5, people: 88, model: 'buildings/flats_l2_2x2_a' },
  { id: 'flats32a', name: 'Green-roof tower', zone: 1, size: 2, tier: 6, people: 125, model: 'buildings/flats_l3_2x2_a' },
  { id: 'apartments13a', name: 'Garden apartments', zone: 1, size: 3, tier: 2, people: 50, model: 'buildings/apartments_l1_3x3_a' },
  { id: 'house23a', name: 'Terraced row', zone: 1, size: 3, tier: 2, people: 50, model: 'buildings/house_l2_3x3_a' },
  { id: 'house33a', name: 'Manor', zone: 1, size: 3, tier: 3, people: 75, model: 'buildings/house_l3_3x3_a' },
  { id: 'flats13a', name: 'Brick estate', zone: 1, size: 3, tier: 4, people: 132, model: 'buildings/flats_l1_3x3_a' },
  { id: 'flats23a', name: 'Courtyard estate', zone: 1, size: 3, tier: 5, people: 199, model: 'buildings/flats_l2_3x3_a' },
  { id: 'flats33a', name: 'Twin towers', zone: 1, size: 3, tier: 6, people: 282, model: 'buildings/flats_l3_3x3_a' },
  { id: 'shop11a', name: 'Corner shop', zone: 2, size: 1, tier: 1, people: 4, model: 'buildings/shop_l1_1x1_a' },
  { id: 'shop21a', name: 'Shop', zone: 2, size: 1, tier: 2, people: 6, model: 'buildings/shop_l2_1x1_a' },
  { id: 'shop31a', name: 'Boutique', zone: 2, size: 1, tier: 3, people: 9, model: 'buildings/shop_l3_1x1_a' },
  { id: 'offices11a', name: 'Small offices', zone: 2, size: 1, tier: 4, people: 16, model: 'buildings/offices_l1_1x1_a' },
  { id: 'offices21a', name: 'Glass offices', zone: 2, size: 1, tier: 5, people: 26, model: 'buildings/offices_l2_1x1_a' },
  { id: 'offices31a', name: 'Slim office tower', zone: 2, size: 1, tier: 6, people: 40, model: 'buildings/offices_l3_1x1_a' },
  { id: 'tower31a', name: 'Skyscraper', zone: 2, size: 1, tier: 6, people: 40, model: 'buildings/tower_l3_1x1_a' },
  { id: 'shop12a', name: 'Shopping parade', zone: 2, size: 2, tier: 1, people: 15, model: 'buildings/shop_l1_2x2_a' },
  { id: 'shop22a', name: 'Supermarket', zone: 2, size: 2, tier: 2, people: 22, model: 'buildings/shop_l2_2x2_a' },
  { id: 'office22a', name: 'Office building', zone: 2, size: 2, tier: 3, people: 33, model: 'buildings/office_l2_2x2_a' },
  { id: 'shop32a', name: 'Department store', zone: 2, size: 2, tier: 3, people: 33, model: 'buildings/shop_l3_2x2_a' },
  { id: 'offices12a', name: 'Office block', zone: 2, size: 2, tier: 4, people: 59, model: 'buildings/offices_l1_2x2_a' },
  { id: 'offices22a', name: 'Office tower', zone: 2, size: 2, tier: 5, people: 96, model: 'buildings/offices_l2_2x2_a' },
  { id: 'offices32a', name: 'Tall office tower', zone: 2, size: 2, tier: 6, people: 147, model: 'buildings/offices_l3_2x2_a' },
  { id: 'mall13a', name: 'Shopping centre', zone: 2, size: 3, tier: 2, people: 50, model: 'buildings/mall_l1_3x3_a' },
  { id: 'shop23a', name: 'Retail park', zone: 2, size: 3, tier: 2, people: 50, model: 'buildings/shop_l2_3x3_a' },
  { id: 'shop33a', name: 'Grand arcade', zone: 2, size: 3, tier: 3, people: 75, model: 'buildings/shop_l3_3x3_a' },
  { id: 'offices13a', name: 'Business centre', zone: 2, size: 3, tier: 4, people: 132, model: 'buildings/offices_l1_3x3_a' },
  { id: 'offices23a', name: 'Headquarters', zone: 2, size: 3, tier: 5, people: 215, model: 'buildings/offices_l2_3x3_a' },
  { id: 'offices33a', name: 'Grand tower', zone: 2, size: 3, tier: 6, people: 331, model: 'buildings/offices_l3_3x3_a' },
  { id: 'workshop11a', name: 'Workshop', zone: 3, size: 1, tier: 1, people: 5, model: 'buildings/workshop_l1_1x1_a' },
  { id: 'factory21a', name: 'Small factory', zone: 3, size: 1, tier: 2, people: 7, model: 'buildings/factory_l2_1x1_a' },
  { id: 'factory31a', name: 'Machine works', zone: 3, size: 1, tier: 3, people: 10, model: 'buildings/factory_l3_1x1_a' },
  { id: 'works11a', name: 'Boiler yard', zone: 3, size: 1, tier: 4, people: 14, model: 'buildings/works_l1_1x1_a' },
  { id: 'works21a', name: 'Process works', zone: 3, size: 1, tier: 5, people: 19, model: 'buildings/works_l2_1x1_a' },
  { id: 'works31a', name: 'Refining works', zone: 3, size: 1, tier: 6, people: 25, model: 'buildings/works_l3_1x1_a' },
  { id: 'factory12a', name: 'Factory', zone: 3, size: 2, tier: 1, people: 18, model: 'buildings/factory_l1_2x2_a' },
  { id: 'factory22a', name: 'Brick factory', zone: 3, size: 2, tier: 2, people: 26, model: 'buildings/factory_l2_2x2_a' },
  { id: 'factory32a', name: 'Modern factory', zone: 3, size: 2, tier: 3, people: 37, model: 'buildings/factory_l3_2x2_a' },
  { id: 'works12a', name: 'Depot works', zone: 3, size: 2, tier: 4, people: 52, model: 'buildings/works_l1_2x2_a' },
  { id: 'works22a', name: 'Chemical works', zone: 3, size: 2, tier: 5, people: 70, model: 'buildings/works_l2_2x2_a' },
  { id: 'works32a', name: 'Tank works', zone: 3, size: 2, tier: 6, people: 92, model: 'buildings/works_l3_2x2_a' },
  { id: 'factory13a', name: 'Large factory', zone: 3, size: 3, tier: 1, people: 41, model: 'buildings/factory_l1_3x3_a' },
  { id: 'factory23a', name: 'Mill', zone: 3, size: 3, tier: 2, people: 58, model: 'buildings/factory_l2_3x3_a' },
  { id: 'factory33a', name: 'Assembly plant', zone: 3, size: 3, tier: 3, people: 83, model: 'buildings/factory_l3_3x3_a' },
  { id: 'works13a', name: 'Heavy works', zone: 3, size: 3, tier: 4, people: 116, model: 'buildings/works_l1_3x3_a' },
  { id: 'works23a', name: 'Refinery', zone: 3, size: 3, tier: 5, people: 157, model: 'buildings/works_l2_3x3_a' },
  { id: 'works33a', name: 'Grand refinery', zone: 3, size: 3, tier: 6, people: 207, model: 'buildings/works_l3_3x3_a' },
];

const GROUP_OF_ZONE = ['homes', 'homes', 'shops', 'industry'] as const;

const all: BuildingType[] = [
  ...PLACED,
  ...GROWN.map((g): BuildingType => ({
    id: g.id, name: g.name, group: GROUP_OF_ZONE[g.zone], model: g.model, w: g.size, h: g.size,
    cost: g.people * 30, upkeep: 0, zone: g.zone, tier: g.tier, people: g.people,
  })),
];

export const BUILDINGS: ReadonlyMap<string, BuildingType> = new Map(all.map((t) => [t.id, t]));

export function buildingType(id: string): BuildingType {
  const type = BUILDINGS.get(id);
  if (!type) throw new Error(`Unknown building: ${id}`);
  return type;
}

/** Zoned buildings by zone and size, smallest tier first. */
export function grownTypes(zone: number, size: number): readonly BuildingType[] {
  return GROWN_BY_KEY.get(zone * 10 + size) ?? [];
}
const GROWN_BY_KEY = new Map<number, BuildingType[]>();
for (const t of all) {
  if (!t.zone) continue;
  const key = t.zone * 10 + t.w;
  const list = GROWN_BY_KEY.get(key) ?? [];
  list.push(t);
  GROWN_BY_KEY.set(key, list);
}
for (const list of GROWN_BY_KEY.values()) list.sort((a, b) => a.tier! - b.tier!);
