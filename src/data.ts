export const metroLines = [
  'Red Line',
  'Yellow Line',
  'Blue Line',
  'Green Line',
  'Violet Line',
  'Pink Line',
  'Magenta Line',
  'Grey Line',
  'Airport Express / Orange Line',
  'Aqua Line',
  'Rapid Metro',
] as const;

export type MetroLine = (typeof metroLines)[number];
export type Shift = 'A Shift' | 'B Shift' | 'C Shift';

export interface Member {
  id: string;
  username: string;
  line: MetroLine;
  shift: Shift;
  status: 'Verified' | 'Pending' | 'Deactivated';
  joined: string;
  invitedBy?: string;
  lastActive: string;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  verified: boolean;
}

export interface NearbyMember {
  id: string;
  name: string;
  line: string;
  distance: string;
  shift: Shift;
  station: string;
  initials: string;
  color: string;
  available: boolean;
  verified: boolean;
}

export interface ReportComment {
  id: string;
  author: string;
  text: string;
  time: string;
}

export interface SafetyReport {
  id: string;
  person: string;
  role: string;
  line: string;
  reason: string;
  votes: number;
  comments: ReportComment[];
  time: string;
  escalated: boolean;
  voted: boolean;
  flagged?: boolean;
}

export interface Officer {
  id: string;
  name: string;
  rank: string;
  unit: string;
  designation: string;
  category: 'Emergency' | 'Workplace' | 'Sexual Harassment' | 'Misconduct';
  phone: string;
  email: string;
  verified: string;
  sourceUrl: string;
}

export interface AppAlert {
  id: string;
  title: string;
  message: string;
  time: string;
  type: 'sos' | 'report' | 'call' | 'system' | 'shift';
  read: boolean;
}

export interface SafetySettings {
  voiceTrigger: boolean;
  locationSharing: boolean;
  backgroundLocation: boolean;
  smsFallback: boolean;
  lockScreenDetails: boolean;
  nearbyVisibility: boolean;
  soundFeedback: boolean;
}

export const demoMember: Member = {
  id: 'member-ananya',
  username: 'Ananya Sharma',
  line: 'Blue Line',
  shift: 'B Shift',
  status: 'Verified',
  joined: '12 Jan 2026',
  invitedBy: 'Meera Nair',
  lastActive: 'Now',
};

export const initialContacts: Contact[] = [
  { id: 'c1', name: 'Father', phone: '9876543210', relationship: 'Family', verified: true },
];

export const nearbyMembers: NearbyMember[] = [
  {
    id: 'n1',
    name: 'Priya Verma',
    line: 'Blue Line',
    distance: '240 m',
    shift: 'B Shift',
    station: 'Rajiv Chowk',
    initials: 'PV',
    color: '#d4af37',
    available: true,
    verified: true,
  },
  {
    id: 'n2',
    name: 'Sneha Reddy',
    line: 'Blue Line',
    distance: '460 m',
    shift: 'B Shift',
    station: 'Barakhamba Road',
    initials: 'SR',
    color: '#e8798d',
    available: true,
    verified: true,
  },
  {
    id: 'n3',
    name: 'Kavya Singh',
    line: 'Yellow Line',
    distance: '720 m',
    shift: 'B Shift',
    station: 'Karol Bagh',
    initials: 'KS',
    color: '#7dd3fc',
    available: true,
    verified: true,
  },
  {
    id: 'n4',
    name: 'Ritu Das',
    line: 'Green Line',
    distance: '890 m',
    shift: 'B Shift',
    station: 'Inderlok',
    initials: 'RD',
    color: '#a7f3d0',
    available: false,
    verified: true,
  },
];

export const initialReports: SafetyReport[] = [
  {
    id: 'r1',
    person: 'Ramesh Kumar',
    role: 'Faculty · CSE Department',
    line: 'Blue Line',
    reason: 'Misbehaved with multiple women during evening hours near the station exit.',
    votes: 12,
    comments: [
      { id: 'cm1', author: 'Verified member', text: 'I also faced this behaviour from him.', time: '2h ago' },
      { id: 'cm2', author: 'Verified member', text: 'Please maintain distance and report to the designated authority.', time: '1h ago' },
      { id: 'cm3', author: 'Verified member', text: 'Thank you for sharing. Stay safe.', time: '42m ago' },
    ],
    time: '3h ago',
    escalated: true,
    voted: false,
  },
  {
    id: 'r2',
    person: 'Unknown person',
    role: 'Not a member',
    line: 'Yellow Line',
    reason: 'Repeatedly followed a woman from the platform toward the parking area.',
    votes: 4,
    comments: [{ id: 'cm4', author: 'Verified member', text: 'Please use the emergency guide and inform police.', time: '5h ago' }],
    time: '6h ago',
    escalated: false,
    voted: false,
  },
  {
    id: 'r3',
    person: 'Vendor staff',
    role: 'Contractor · Food court',
    line: 'Pink Line',
    reason: 'Made inappropriate comments to two women near the shuttle bay.',
    votes: 7,
    comments: [{ id: 'cm5', author: 'Verified member', text: 'This should be escalated for review.', time: '1d ago' }],
    time: '1d ago',
    escalated: true,
    voted: false,
  },
];

// Only authorized public contacts are shown. Named senior women officers and Internal Committee
// contacts must be supplied by CISF through an authorized directory; none were invented here.
export const officers: Officer[] = [
  {
    id: 'o1',
    name: 'Emergency Response',
    rank: 'National emergency',
    unit: 'Government of India',
    designation: 'Immediate danger',
    category: 'Emergency',
    phone: '112',
    email: '',
    verified: 'Verified public emergency number',
    sourceUrl: 'https://backend.delhimetrorail.com/documents/1039/Important_Contacts_and_Links_25_june_2021.pdf',
  },
  {
    id: 'o2',
    name: 'CISF Unit DMRC Helpline',
    rank: '24×7 public helpline',
    unit: 'CISF · Delhi Metro Rail Corporation',
    designation: 'Metro security assistance',
    category: 'Emergency',
    phone: '155655',
    email: '',
    verified: 'Verified public CISF/DMRC helpline',
    sourceUrl: 'https://x.com/CISFHQrs/status/1141247088757313538',
  },
  {
    id: 'o3',
    name: 'DMRC Helpline',
    rank: '24×7 public helpline',
    unit: 'Delhi Metro Rail Corporation',
    designation: 'Metro travel and security assistance',
    category: 'Emergency',
    phone: '155370',
    email: 'helpline@dmrc.org',
    verified: 'Verified public DMRC helpline',
    sourceUrl: 'https://backend.delhimetrorail.com/documents/1039/Important_Contacts_and_Links_25_june_2021.pdf',
  },
  {
    id: 'o4',
    name: 'Women Helpline',
    rank: 'Public helpline',
    unit: 'Delhi/NCR emergency support',
    designation: 'Women safety assistance',
    category: 'Emergency',
    phone: '1091',
    email: '',
    verified: 'Verified public DMRC contact list',
    sourceUrl: 'https://backend.delhimetrorail.com/documents/1039/Important_Contacts_and_Links_25_june_2021.pdf',
  },
  {
    id: 'o5',
    name: 'Delhi Police Metro',
    rank: 'Public helpline',
    unit: 'Delhi Police · Metro operations',
    designation: 'Metro police assistance',
    category: 'Emergency',
    phone: '1511',
    email: '',
    verified: 'Verified public DMRC contact list',
    sourceUrl: 'https://backend.delhimetrorail.com/documents/1039/Important_Contacts_and_Links_25_june_2021.pdf',
  },
  {
    id: 'o6',
    name: 'CISF HQ Public Feedback / PRO',
    rank: 'Official public contact',
    unit: 'Central Industrial Security Force',
    designation: 'Request authorized officer or Internal Committee details',
    category: 'Workplace',
    phone: '',
    email: 'dcpro@cisf.gov.in',
    verified: 'Verified CISF public feedback contact',
    sourceUrl: 'https://www.cisf.gov.in/feedback_hindi.php',
  },
];

export const initialAlerts: AppAlert[] = [
  {
    id: 'a1',
    title: 'Your safety check-in is ready',
    message: 'Confirm that you reached home safely after your B Shift.',
    time: '10 min ago',
    type: 'system',
    read: false,
  },
  {
    id: 'a2',
    title: 'Red Flag report escalated',
    message: 'A report you supported reached 6+ verified votes and was sent for authorized review.',
    time: '2h ago',
    type: 'report',
    read: false,
  },
  {
    id: 'a3',
    title: 'Priya is available nearby',
    message: 'A verified colleague on B Shift is available within 500 m.',
    time: '3h ago',
    type: 'shift',
    read: true,
  },
  {
    id: 'a4',
    title: 'Missed internet call',
    message: 'Sneha Reddy tried to reach you through THRINETRA.',
    time: 'Yesterday',
    type: 'call',
    read: true,
  },
];

export const defaultSettings: SafetySettings = {
  voiceTrigger: true,
  locationSharing: true,
  backgroundLocation: false,
  smsFallback: true,
  lockScreenDetails: false,
  nearbyVisibility: true,
  soundFeedback: true,
};

export const adminMembers: Member[] = [
  demoMember,
  { id: 'm2', username: 'Meera Nair', line: 'Blue Line', shift: 'A Shift', status: 'Verified', joined: '04 Nov 2025', lastActive: '12 min ago' },
  { id: 'm3', username: 'Priya Verma', line: 'Blue Line', shift: 'B Shift', status: 'Verified', joined: '19 Dec 2025', invitedBy: 'Meera Nair', lastActive: 'Now' },
  { id: 'm4', username: 'Sneha Reddy', line: 'Yellow Line', shift: 'C Shift', status: 'Verified', joined: '05 Dec 2026', invitedBy: 'Ananya Sharma', lastActive: '2 days ago' },
  { id: 'm5', username: 'Kavya Singh', line: 'Blue Line', shift: 'B Shift', status: 'Verified', joined: '22 Aug 2025', lastActive: '1h ago' },
  { id: 'm6', username: 'Ritu Das', line: 'Green Line', shift: 'A Shift', status: 'Deactivated', joined: '11 Mar 2025', lastActive: '18 days ago' },
];

export const guideItems = [
  {
    id: 'g1',
    title: 'If you feel unsafe right now',
    summary: 'Move toward a staffed, well-lit public place and trigger SOS.',
    steps: [
      'Press and hold the SOS control for 3 seconds, or say your saved command.',
      'Share your live location with a trusted contact if it is safe to do so.',
      'Call 112 when you can speak safely. Follow the operator’s instructions.',
      'Do not confront the person. Move toward CCTV coverage, staff or other women.',
    ],
  },
  {
    id: 'g2',
    title: 'Missed metro after a night shift',
    summary: 'Use the verified nearby network before travelling alone.',
    steps: [
      'Open Nearby and turn on your shift availability.',
      'Check that the colleague is verified and within your chosen radius.',
      'Use the in-app call to coordinate a meeting point.',
      'Share your journey status with a trusted contact.',
    ],
  },
  {
    id: 'g3',
    title: 'Reporting inappropriate behaviour',
    summary: 'Reports are anonymous to members and published immediately.',
    steps: [
      'Submit only factual information you personally observed.',
      'Do not include phone numbers, addresses or unverified accusations.',
      'Support relevant reports with one vote per verified account.',
      'Six or more verified votes trigger authorized review, not a finding of guilt.',
    ],
  },
  {
    id: 'g4',
    title: 'Protecting your location privacy',
    summary: 'Location sharing is always opt-in and can be stopped instantly.',
    steps: [
      'Turn off nearby visibility when you do not want to be discovered.',
      'Use temporary sharing during a journey rather than all-day sharing.',
      'Review device permissions in Safety Settings.',
      'THRINETRA never makes your live location public to ordinary members.',
    ],
  },
];
