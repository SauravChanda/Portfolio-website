/** What the button under a tip does. See `showMe` in PortfolioShell. */
export type Show = "play" | "jump" | "time" | "weather" | "sound" | "about" | { stop: number };

export interface Tip {
  text: string;
  /** The same for a finger. Without it there is nothing to do there without a mouse. */
  tap?: string;
  /** The stop where it can be done. Everywhere, if left out. */
  stop?: number;
  show?: { what: Show; label: string };
}

/**
 * What there is to do here, for "Did you know?". Only things to do, and nothing about how the site was made. The first one
 * of every stop also comes up by itself there, once.
 */
export const TIPS: readonly Tip[] = [
  { stop: 0, text: "Click anywhere on the ground, and an agent comes out to build something there.", tap: "Tap anywhere on the ground, and an agent comes out to build something there." },
  { stop: 1, text: "Click on the workbench, and it starts building another app.", tap: "Tap the workbench, and it starts building another app." },
  { stop: 2, text: "Click on the containers to put one more agent to work.", tap: "Tap the containers to put one more agent to work." },
  { stop: 3, text: "You can drag the end of a pipe, pull it off, and plug it in somewhere else.", tap: "Tap the machines, and one tank fills up the other." },
  { stop: 3, text: "Click on the machines, and one tank fills up the other." },
  { stop: 4, text: "Click on the ground by the clinic, and a patient lands there by parachute.", tap: "Tap the ground by the clinic, and a patient lands there by parachute." },
  { stop: 5, text: "Click anywhere on the map, and a truck drives there.", tap: "Tap anywhere on the map, and a truck drives there." },
  { stop: 6, text: "Click on the screen to ask it the next question about me.", tap: "Tap the screen to ask it the next question about me." },
  { text: "That's me in the cab. Click on me to get to know me.", tap: "That's me in the cab. Tap me to get to know me.", show: { what: "about", label: "Say hello" } },
  { text: "You can hold the mouse down and drag to look around." },
  { text: "You can pull the sun around its dial and make it night.", tap: "You can pull the sun around its dial and make it night.", show: { what: "time", label: "Open the dial" } },
  { text: "You can make it rain, or let it snow.", tap: "You can make it rain, or let it snow.", show: { what: "weather", label: "Change the weather" } },
  { text: "You can turn the music down and leave only the wind and the birds.", tap: "You can turn the music down and leave only the wind and the birds.", show: { what: "sound", label: "Open the radio" } },
  { text: "Click on a stop far ahead in the bar with the little map, and my machine jumps to get there.", show: { what: "jump", label: "Make it jump" } },
  { text: "Press T for the time of day, W for the weather, and M to make it quiet." },
];
