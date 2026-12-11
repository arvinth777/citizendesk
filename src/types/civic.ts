export type CivicCategory =
  | "pothole"
  | "garbage"
  | "streetlight"
  | "water_leak"
  | "road_damage"
  | "other";

export type CivicStatus = "open" | "verified" | "in_progress" | "resolved";

export type OfficialRoleTag =
  | "councillor"
  | "roads"
  | "water"
  | "electrical"
  | "sanitation"
  | "commissioner"
  | "general";

export interface MunicipalityContact {
  name?: string;
  department: string;
  designation: string;
  email: string;
  phone: string;
  office?: string;
  roleTag?: OfficialRoleTag;
  priority?: "primary" | "secondary";
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface WardMetadata {
  wardNumber?: string;
  wardName?: string;
  zoneName?: string;
  constituency?: string;
  grievancePortalUrl?: string;
}

export interface MunicipalityInfo {
  municipality: {
    name: string;
    type: string;
    district: string;
    state: string;
    portalUrl?: string;
  };
  ward?: WardMetadata;
  electedRepresentatives?: MunicipalityContact[];
  contacts: MunicipalityContact[];
  escalationEmails?: string[];
  emailTemplate?: {
    subject: string;
    body: string;
  };
  socialPostDraft?: string;
  sources?: GroundingSource[];
}

export interface CivicPulseItem {
  id: string;
  title: string;
  summary: string;
  kind: "complaint" | "fix" | "advisory";
  category: CivicCategory;
  neighborhood: string;
  sourceName: string;
  sourceUrl?: string;
  publishedHint?: string;
  estimatedSeverity: number;
}

export interface CivicPulseResponse {
  locationSummary: string;
  items: CivicPulseItem[];
  sources: GroundingSource[];
  fetchedAt: string;
}

export interface CivicReport {
  id: string;
  description: string;
  category: CivicCategory;
  severity: number;
  status: CivicStatus;
  lat: number;
  lng: number;
  address: string;
  photoUrl: string;
  mediaType?: "image" | "video" | "none";
  resolutionPhotoUrl?: string;
  resolutionMediaType?: "image" | "video" | "none";
  reporterId: string;
  reporterName: string;
  priorityScore: number;
  escalationSummary: string;
  corroborationCount: number;
  municipalityInfo?: MunicipalityInfo | null;
  createdAt?: any;
  updatedAt?: any;
  resolvedAt?: any;
}

export interface CrewAssignment {
  crewName: string;
  specialty?: string;
  assignedIssueIds: string[];
  routeSummary: string;
}

export interface DispatchPlan {
  id: string;
  planTitle: string;
  status: "active" | "completed" | "archived";
  crews: CrewAssignment[];
  createdBy?: string;
  createdAt?: any;
}

export interface DocumentaryChapter {
  id: string;
  caseCode: string;
  title: string;
  neighborhood: string;
  category: CivicCategory;
  durationSec: number;
  imageUrl: string;
  caption: string;
  outcome: string;
  coordinates: string;
  lat: number;
  lng: number;
}
