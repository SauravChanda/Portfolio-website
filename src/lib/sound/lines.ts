/**
 * What Saurav says, when somebody asks for it: how long it takes, his words in the pieces in which they are shown and when each
 * begins, in seconds, and how loud he is twelve times a second, 0 to 9, which his mouth goes by. The recordings are in
 * public/voice, made with his voice in ElevenLabs.
 */
export interface Line {
  long: number;
  says: readonly (readonly [number, string])[];
  shape: string;
}
export const LINES = {
  start: {
    long: 8.64,
    says: [
      [0, "Hi, I'm Saurav."],
      [1.86, "I build AI agents, the kind that write real software."],
      [6.1, "Take a walk with me, and I'll show you around."],
    ],
    shape: "09721000383793100000004939526956231101100000437433539412289523014100000000929550701210122235427443220000",
  },
  jboxai: {
    long: 14.24,
    says: [
      [0, "This is JboxAI. I co-founded it, and built most of the platform."],
      [5.06, "People describe what they want in plain words,"],
      [7.74, "and it draws a map of the whole product before it writes any code."],
      [12.02, "That map saves a lot of rework."],
    ],
    shape: "293752299862147231000000919855333310164892156243323110000000009297326736699344151077541222100377267475552507007941972302282972661203441511000000294373127626436731231101000",
  },
  agents: {
    long: 9.2,
    says: [
      [0, "Getting one agent to write code is easy now."],
      [3.06, "Getting a lot of them to work side by side, without stepping on each other?"],
      [7.46, "That's what I work on these days."],
    ],
    shape: "39665286556465930653363144321100000002776422894865794224558133210005682222744438451000000069229999442121211100",
  },
  specc: {
    long: 12.56,
    says: [
      [0, "Specc is a tool I led at Ymir."],
      [2.58, "Every new integration used to wait for a developer."],
      [5.78, "With Specc, people draw it instead."],
      [8.58, "Gemini suggests what goes where, and a person always confirms."],
    ],
    shape: "1179268648756979741411110000000571654555242222431424613862221200000000732095100009595199823113000000000395662939311168186121320014554973339561312101100",
  },
  clinic: {
    long: 9.68,
    says: [
      [0, "I led the engineering of Dr.Dropin."],
      [2.66, "People in Norway use it to book a doctor, and to meet them on video."],
      [6.62, "The doctor only arrives by parachute on this site, though."],
    ],
    shape: "29794546437453506315140100000002948667954254925445448505230064569253449441000001629258446889619207583524132242021100",
  },
  map: {
    long: 10.16,
    says: [
      [0, "Before all this, I built a map editor at ATI Motors."],
      [4.1, "People used it to make maps for autonomous vehicles,"],
      [7.26, "the kind that carry cargo from one place to another."],
    ],
    shape: "27195597523210008494537549315451251731111021000000939693543553264122924564621321211000038567942862697462153363153142201000",
  },
  mcp: {
    long: 6.08,
    says: [
      [0, "I also built this site so that an AI can read it."],
      [3.46, "Connect yours, and ask it about my work."],
    ],
    shape: "4959373960822634129787507868352211110000007671934310055424729556244421100",
  },
  end: {
    long: 6.08,
    says: [
      [0, "Thanks for walking with me."],
      [1.7, "If you're building something with agents, write to me."],
      [4.7, "I'd like to hear about it."],
    ],
    shape: "0952979374301100000004696598628455636412331000194831000007861838544110000",
  },
} as const satisfies Record<string, Line>;
export type LineId = keyof typeof LINES;
