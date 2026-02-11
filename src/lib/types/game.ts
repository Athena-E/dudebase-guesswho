export interface CardData {
  id: string;
  imgSrc: string;
  text: string;
  isFlipped: boolean;
  isGuessing: boolean;
}

export interface Player {
  id: string;
  name?: string;
}

export interface GameState {
  // cards: CardData[];
  cards: { [key: string]: CardData[] };
  players: Player[];
  hostId: string;
  status: "waiting" | "in-progress" | "finished";
  turn?: string; // Player ID whose turn it is
  gameMode: "chat" | "vc";
}
