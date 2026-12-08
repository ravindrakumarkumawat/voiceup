/**
 * Browser text-to-speech voice for a persona. Voice availability differs per
 * browser/OS, so we try named voices first, then any voice for `lang`, then the
 * default. pitch/rate keep personas distinct even when they share a voice.
 */
export interface PersonaVoice {
  lang: string;            // BCP-47, e.g. "en-IN"
  preferred: string[];     // voice-name fragments, best first (Chrome "Google …" + macOS/Windows names)
  pitch: number;           // 0–2, default 1
  rate: number;            // 0.1–10, default 1
}

export interface Scenario {
  id: string;
  title: string;
  description: string;
  personaName: string;
  accent: string;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  activationPhrase: string;
  voice: PersonaVoice;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "social_party_stranger",
    title: "Party Stranger",
    description: "Strike up a conversation with someone you've never met at a house party.",
    personaName: "Priya",
    accent: "Indian English",
    difficulty: "easy",
    tags: ["social", "small-talk"],
    activationPhrase: "Hey, great party right?",
    voice: { lang: "en-IN", preferred: ["Isha", "Veena", "Lekha", "Heera", "Neerja"], pitch: 1.1, rate: 1.0 },
  },
  {
    id: "work_job_interview",
    title: "Job Interview",
    description: "Interview for your dream role. Answer tough behavioural questions confidently.",
    personaName: "James",
    accent: "British English",
    difficulty: "hard",
    tags: ["work", "career"],
    activationPhrase: "So, tell me about yourself.",
    voice: { lang: "en-GB", preferred: ["Google UK English Male", "Daniel", "Arthur", "Oliver", "George", "Ryan"], pitch: 0.9, rate: 0.92 },
  },
  {
    id: "dating_first_date",
    title: "First Date",
    description: "Keep the conversation flowing without over-explaining yourself.",
    personaName: "Alex",
    accent: "British English",
    difficulty: "medium",
    tags: ["dating", "social"],
    activationPhrase: "I've been looking forward to this all week.",
    voice: { lang: "en-GB", preferred: ["Google UK English Female", "Serena", "Kate", "Stephanie", "Martha", "Libby", "Hazel"], pitch: 1.05, rate: 0.98 },
  },
  {
    id: "work_difficult_feedback",
    title: "Giving Hard Feedback",
    description: "Deliver critical feedback to a colleague without damaging the relationship.",
    personaName: "Morgan",
    accent: "Neutral English",
    difficulty: "hard",
    tags: ["work", "conflict"],
    activationPhrase: "Hey, do you have a minute to chat?",
    voice: { lang: "en-US", preferred: ["Google US English", "Samantha", "Ava", "Allison", "Jenny", "Aria", "Zira"], pitch: 1.0, rate: 0.95 },
  },
  {
    id: "social_networking_event",
    title: "Networking Event",
    description: "Make memorable first impressions and exchange genuine value.",
    personaName: "Kenji",
    accent: "Japanese-accented English",
    difficulty: "medium",
    tags: ["social", "networking"],
    activationPhrase: "I saw you speaking earlier — really interesting perspective.",
    voice: { lang: "en-US", preferred: ["Aaron", "Evan", "Tom", "Alex", "Guy", "David", "Fred"], pitch: 0.95, rate: 0.88 },
  },
];
