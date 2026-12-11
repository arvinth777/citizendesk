import { CivicReport, DispatchPlan, DocumentaryChapter } from "../types/civic";

export const CIVIC_IMAGES = {
  heroDusk: "/images/civic_hero_aerial_dusk_1797014101006.jpg",
  stoneTexture: "/images/texture_architectural_stone_1797014100660.jpg",
  crewRepair: "/images/civic_crew_field_repair_1797014103049.jpg",
  sanitationMorning: "/images/civic_sanitation_morning_1797014102917.jpg",
  heroBoulevard: "/images/civic_hero_boulevard_1797012749895.jpg",
  pothole: "/images/issue_pothole_road_1797012750950.jpg",
  streetlight: "/images/issue_streetlight_repair_1797012751895.jpg",
  waterMain: "/images/issue_water_main_1797012752523.jpg",
  fieldDossier: "/images/civic_field_dossier_1797012752659.jpg",
} as const;

export const CATEGORY_LABELS: Record<string, string> = {
  pothole: "Pothole",
  water_leak: "Water Leak",
  streetlight: "Streetlight",
  garbage: "Sanitation",
  road_damage: "Road Surface",
  other: "Civic Hazard",
};

export const STATUS_LABELS: Record<string, string> = {
  open: "Filed",
  verified: "Verified",
  in_progress: "Dispatched",
  resolved: "Resolved",
};

export const DOCUMENTARY_CHAPTERS: DocumentaryChapter[] = [
  {
    id: "ch-1",
    caseCode: "CD-4082 · Indiranagar",
    title: "100ft Road Water Main Surge",
    neighborhood: "Indiranagar 100ft Road, Bengaluru",
    category: "water_leak",
    durationSec: 12,
    imageUrl: CIVIC_IMAGES.waterMain,
    caption:
      "At 06:40 AM, a citizen filmed a pressurized sub-surface pipe burst flooding the bus lane. Gemini flagged severity 5/5 and routed directly to BWSSB East.",
    outcome: "Valve isolated in 3 hrs · Asphalt patched",
    coordinates: "12.9784° N, 77.6408° E",
    lat: 12.9784,
    lng: 77.6408,
  },
  {
    id: "ch-2",
    caseCode: "CD-4079 · Koramangala",
    title: "80ft Road Deep Crater Repair",
    neighborhood: "Koramangala 4th Block, Bengaluru",
    category: "pothole",
    durationSec: 12,
    imageUrl: CIVIC_IMAGES.pothole,
    caption:
      "After 14 neighborhood corroborations within 150 meters, Citizen Desk automatically elevated this commuter-lane crater into Crew Alpha's morning route.",
    outcome: "Hot-mix resurfaced · Verified by 4 residents",
    coordinates: "12.9352° N, 77.6245° E",
    lat: 12.9352,
    lng: 77.6245,
  },
  {
    id: "ch-3",
    caseCode: "CD-4074 · Jayanagar",
    title: "Pedestrian Crossing Lamp Outage",
    neighborhood: "Jayanagar 4th Block, Bengaluru",
    category: "streetlight",
    durationSec: 12,
    imageUrl: CIVIC_IMAGES.streetlight,
    caption:
      "Four consecutive overhead LED streetlamps went dark beside the evening library crossing. BESCOM maintenance crews restored full illumination within 24 hours.",
    outcome: "Ballast & LED fixture replaced · Illuminated",
    coordinates: "12.9250° N, 77.5938° E",
    lat: 12.925,
    lng: 77.5938,
  },
  {
    id: "ch-4",
    caseCode: "CD-4068 · Malleshwaram",
    title: "8th Cross Morning Sanitation Clearance",
    neighborhood: "Margosa Road, Malleshwaram",
    category: "garbage",
    durationSec: 12,
    imageUrl: CIVIC_IMAGES.sanitationMorning,
    caption:
      "Overdue transfer bins were photographed at dawn, matched with BBMP Solid Waste Ward 65, and cleared with fresh segregated municipal receptacles.",
    outcome: "Ward cleared · Segregated bins installed",
    coordinates: "12.9901° N, 77.5525° E",
    lat: 12.9901,
    lng: 77.5525,
  },
];

const daysAgo = (n: number) => ({
  seconds: Math.floor((Date.now() - n * 86400 * 1000) / 1000),
  nanoseconds: 0,
  toDate: () => new Date(Date.now() - n * 86400 * 1000),
});

export const SHOWCASE_REPORTS: CivicReport[] = [
  {
    id: "cd-case-indiranagar-water",
    description:
      "High-pressure municipal water main leak erupting through kerb joint beside 12th Main junction; continuous runoff across two traffic lanes.",
    category: "water_leak",
    severity: 5,
    status: "open",
    lat: 12.9784,
    lng: 77.6408,
    address: "100 Feet Road, Indiranagar, Bengaluru 560038",
    photoUrl: CIVIC_IMAGES.waterMain,
    mediaType: "image",
    reporterId: "demo-citizen-ananya",
    reporterName: "Ananya Rao",
    priorityScore: 96,
    escalationSummary:
      "Critical potable water loss and hydroplaning hazard on 100ft Road arterial corridor. Immediate BWSSB East Division valve shutoff and sleeve replacement recommended.",
    corroborationCount: 19,
    municipalityInfo: {
      municipality: {
        name: "Bangalore Water Supply and Sewerage Board (BWSSB)",
        type: "Municipal Utility Board",
        district: "Bengaluru Urban",
        state: "Karnataka",
        portalUrl: "https://bwssb.karnataka.gov.in",
      },
      contacts: [
        {
          department: "East Maintenance Sub-Division",
          designation: "Assistant Executive Engineer",
          email: "aee-east@bwssb.gov.in",
          phone: "1916",
          priority: "primary",
        },
        {
          department: "BBMP Central Control Room",
          designation: "24x7 Civic Helpline",
          email: "comm@bbmp.gov.in",
          phone: "1533",
          priority: "secondary",
        },
      ],
    },
    createdAt: daysAgo(1),
  },
  {
    id: "cd-case-koramangala-pothole",
    description:
      "Deep waterlogged pothole spanning nearly 1.2 meters near Sony World bus stop; two-wheelers forced into oncoming lane during peak evening traffic.",
    category: "pothole",
    severity: 5,
    status: "verified",
    lat: 12.9352,
    lng: 77.6245,
    address: "80 Feet Road, Koramangala 4th Block, Bengaluru 560034",
    photoUrl: CIVIC_IMAGES.pothole,
    mediaType: "image",
    reporterId: "demo-citizen-vikram",
    reporterName: "Vikram Deshmukh",
    priorityScore: 91,
    escalationSummary:
      "Verified high-severity carriageway crater with 14 independent citizen corroborations. Priority hot-mix asphalt patching required by BBMP Road Infrastructure wing.",
    corroborationCount: 14,
    municipalityInfo: {
      municipality: {
        name: "Bruhat Bengaluru Mahanagara Palike (BBMP)",
        type: "Municipal Corporation",
        district: "Bengaluru Urban",
        state: "Karnataka",
        portalUrl: "https://bbmp.gov.in",
      },
      contacts: [
        {
          department: "Road Infrastructure — South Zone",
          designation: "Executive Engineer",
          email: "ee-roads-south@bbmp.gov.in",
          phone: "1533",
          priority: "primary",
        },
      ],
    },
    createdAt: daysAgo(2),
  },
  {
    id: "cd-case-jayanagar-streetlight",
    description:
      "Four overhead LED street lamps non-functional along 11th Main pedestrian corridor outside the public library, leaving crosswalk unlit after 6:30 PM.",
    category: "streetlight",
    severity: 4,
    status: "in_progress",
    lat: 12.925,
    lng: 77.5938,
    address: "11th Main Road, Jayanagar 4th Block, Bengaluru 560011",
    photoUrl: CIVIC_IMAGES.streetlight,
    mediaType: "image",
    reporterId: "demo-citizen-meera",
    reporterName: "Meera Krishnan",
    priorityScore: 82,
    escalationSummary:
      "Electrical feeder outage affecting four pedestrian-zone street poles. BESCOM & BBMP Electrical crew assigned for dusk aerial lift inspection.",
    corroborationCount: 11,
    municipalityInfo: {
      municipality: {
        name: "BBMP Electrical Wing & BESCOM",
        type: "Municipal Utility",
        district: "Bengaluru Urban",
        state: "Karnataka",
        portalUrl: "https://bescom.karnataka.gov.in",
      },
      contacts: [
        {
          department: "Street Lighting Maintenance",
          designation: "Zonal Electrical Engineer",
          email: "electrical-south@bbmp.gov.in",
          phone: "1912",
          priority: "primary",
        },
      ],
    },
    createdAt: daysAgo(3),
  },
  {
    id: "cd-case-cubbon-boulevard",
    description:
      "Cracked stone curbing and uneven storm-drain grate along the shaded pedestrian promenade near Queen's Circle; resolved and re-leveled by civic crew.",
    category: "road_damage",
    severity: 3,
    status: "resolved",
    lat: 12.9716,
    lng: 77.5946,
    address: "Kasturba Road, Cubbon Park Perimeter, Bengaluru 560001",
    photoUrl: CIVIC_IMAGES.crewRepair,
    mediaType: "image",
    resolutionPhotoUrl: CIVIC_IMAGES.heroBoulevard,
    resolutionMediaType: "image",
    reporterId: "demo-citizen-arjun",
    reporterName: "Arjun Nair",
    priorityScore: 64,
    escalationSummary:
      "Pedestrian promenade stone kerb realigned and storm grate secured. Verified complete with post-repair photographic audit.",
    corroborationCount: 9,
    createdAt: daysAgo(6),
    resolvedAt: daysAgo(2),
  },
  {
    id: "cd-case-malleshwaram-sanitation",
    description:
      "Overflowing roadside secondary waste transfer bin behind 8th Cross flower market obstructing footpath access; morning clearance & segregated bins requested.",
    category: "garbage",
    severity: 4,
    status: "open",
    lat: 12.9901,
    lng: 77.5525,
    address: "8th Cross Margosa Road, Malleshwaram, Bengaluru 560003",
    photoUrl: CIVIC_IMAGES.sanitationMorning,
    mediaType: "image",
    reporterId: "demo-citizen-kavya",
    reporterName: "Kavya Subramanian",
    priorityScore: 78,
    escalationSummary:
      "Solid Waste Management compactor clearance overdue at Malleshwaram Ward 65 transfer point. Immediate sanitization requested.",
    corroborationCount: 8,
    createdAt: daysAgo(1),
  },
  {
    id: "cd-case-whitefield-pothole",
    description:
      "Cluster of deep edge-breaks along ITPL Main Road service lane causing bus bottlenecks near Hope Farm signal.",
    category: "pothole",
    severity: 4,
    status: "verified",
    lat: 12.9698,
    lng: 77.7499,
    address: "ITPL Main Road, Whitefield, Bengaluru 560066",
    photoUrl: CIVIC_IMAGES.crewRepair,
    mediaType: "image",
    reporterId: "demo-citizen-rohan",
    reporterName: "Rohan Kulkarni",
    priorityScore: 84,
    escalationSummary:
      "Mahadevapura Zone arterial service lane degradation confirmed by 12 commuters. Scheduled for night resurfacing window.",
    corroborationCount: 12,
    createdAt: daysAgo(4),
  },
];

export const SHOWCASE_DISPATCH_PLAN: DispatchPlan = {
  id: "demo-dispatch-morning",
  planTitle: "Morning Civic Dispatch — Central & East Corridors",
  status: "active",
  crews: [
    {
      crewName: "Crew Alpha — Hydraulic & Asphalt Unit",
      specialty: "Water Mains & Arterial Potholes",
      assignedIssueIds: [
        "cd-case-indiranagar-water",
        "cd-case-koramangala-pothole",
        "cd-case-whitefield-pothole",
      ],
      routeSummary:
        "Starts at Indiranagar 100ft Rd valve isolation, proceeds south to Koramangala 80ft Rd crater, then east toward Whitefield ITPL Main Rd.",
    },
    {
      crewName: "Crew Beta — Electrical & Sanitation Unit",
      specialty: "Street Lighting & Ward Clearance",
      assignedIssueIds: [
        "cd-case-jayanagar-streetlight",
        "cd-case-malleshwaram-sanitation",
      ],
      routeSummary:
        "Covers Jayanagar 4th Block lighting feeder restoration before looping northwest to Malleshwaram 8th Cross waste clearance.",
    },
  ],
  createdBy: "demo-admin",
  createdAt: daysAgo(0),
};
