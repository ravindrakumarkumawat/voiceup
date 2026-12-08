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
  /** Hints for picking an ElevenLabs voice from the user's account */
  gender: "female" | "male";
  accent: "indian" | "british" | "american" | "australian" | "irish" | "african" | "japanese";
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
  /** Scenario-specific behaviour for the persona (who they are, what they want, how hard to push) */
  brief?: string;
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
    voice: { lang: "en-IN", preferred: ["Isha", "Veena", "Lekha", "Heera", "Neerja"], pitch: 1.1, rate: 1.0, gender: "female", accent: "indian" },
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
    voice: { lang: "en-GB", preferred: ["Google UK English Male", "Daniel", "Arthur", "Oliver", "George", "Ryan"], pitch: 0.9, rate: 0.92, gender: "male", accent: "british" },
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
    voice: { lang: "en-GB", preferred: ["Google UK English Female", "Serena", "Kate", "Stephanie", "Martha", "Libby", "Hazel"], pitch: 1.05, rate: 0.98, gender: "female", accent: "british" },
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
    voice: { lang: "en-US", preferred: ["Google US English", "Samantha", "Ava", "Allison", "Jenny", "Aria", "Zira"], pitch: 1.0, rate: 0.95, gender: "female", accent: "american" },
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
    voice: { lang: "en-US", preferred: ["Aaron", "Evan", "Tom", "Alex", "Guy", "David", "Fred"], pitch: 0.95, rate: 0.88, gender: "male", accent: "japanese" },
  },
  {
    id: "work_sales_pitch",
    title: "Sales Pitch",
    description: "Pitch your product to a busy, sceptical buyer who has five minutes and three competitors.",
    personaName: "Daniela",
    accent: "American English",
    difficulty: "hard",
    tags: ["work", "sales"],
    activationPhrase: "I've got about five minutes. What are you selling?",
    voice: { lang: "en-US", preferred: ["Google US English", "Allison", "Ava", "Samantha", "Jenny", "Aria"], pitch: 0.95, rate: 1.05, gender: "female", accent: "american" },
    brief: "You are Head of Procurement at a mid-size logistics company. You're busy and sceptical. Push back on vague claims, ask about price, ROI and why not a competitor. Warm up only if the user gives specific, concise answers. If they ramble, check your watch out loud.",
  },
  {
    id: "work_difficult_customer",
    title: "Difficult Customer",
    description: "Calm down an upset customer whose order arrived late and broken, and keep them as a customer.",
    personaName: "Ray",
    accent: "Australian English",
    difficulty: "hard",
    tags: ["work", "conflict", "service"],
    activationPhrase: "Look, this is the third time I've called about this order. Third time!",
    voice: { lang: "en-AU", preferred: ["Google Australian English", "Lee", "Gordon", "Karen", "William"], pitch: 0.9, rate: 1.05, gender: "male", accent: "australian" },
    brief: "Your order arrived two weeks late and damaged, and two previous calls went nowhere. You start frustrated and interrupt excuses. You calm down only when the user acknowledges the problem, apologises sincerely without blaming, and offers a concrete fix. Corporate scripts make you angrier.",
  },
  {
    id: "speaking_public_talk",
    title: "Public Speaking",
    description: "Give a short talk to an audience. Speak in longer stretches; the audience reacts and asks questions at the end.",
    personaName: "Maya",
    accent: "Neutral English",
    difficulty: "medium",
    tags: ["speaking", "monologue"],
    activationPhrase: "The floor is yours — what's your talk about today?",
    voice: { lang: "en-US", preferred: ["Google US English", "Samantha", "Ava", "Nicky", "Jenny"], pitch: 1.05, rate: 1.0, gender: "female", accent: "american" },
    brief: "You are the event host and voice of the audience. This is MONOLOGUE practice: the user should do almost all the talking. Keep your replies to one short sentence — an audience-style reaction (\"Interesting — go on.\") or a nudge to continue. After the user signals they've finished, ask exactly one thoughtful audience question about their talk.",
  },
  {
    id: "work_conflict_resolution",
    title: "Conflict Resolution",
    description: "Resolve a tense disagreement with a teammate who feels you took credit for their work.",
    personaName: "Sam",
    accent: "Irish English",
    difficulty: "medium",
    tags: ["work", "conflict"],
    activationPhrase: "Can we talk about the demo yesterday? Because I'm honestly a bit annoyed.",
    voice: { lang: "en-IE", preferred: ["Moira", "Emily", "Connor", "Google UK English Female"], pitch: 1.0, rate: 1.0, gender: "female", accent: "irish" },
    brief: "You built most of the feature the user presented in yesterday's demo, and they didn't mention you. You're hurt more than angry. You soften if the user listens, reflects your feelings back and proposes how to share credit going forward. Defensiveness or dismissiveness makes you dig in.",
  },
  {
    id: "work_salary_negotiation",
    title: "Salary Negotiation",
    description: "Negotiate your offer with a hiring manager who has a budget and wants to close today.",
    personaName: "Chidi",
    accent: "Nigerian English",
    difficulty: "hard",
    tags: ["work", "negotiation", "career"],
    activationPhrase: "We're really excited to make you an offer. Did you get a chance to look at the numbers?",
    voice: { lang: "en-NG", preferred: ["Abeo", "Ezinne", "Google UK English Male", "Daniel"], pitch: 0.92, rate: 0.97, gender: "male", accent: "african" },
    brief: "You are the hiring manager. The offer is 85,000 and your hidden ceiling is 95,000 plus a signing bonus. Never reveal the ceiling. Concede slowly, and only to specific, confident justifications (market data, unique skills, competing offers). Anchor low and test whether the user holds silence after naming a number.",
  },
];
