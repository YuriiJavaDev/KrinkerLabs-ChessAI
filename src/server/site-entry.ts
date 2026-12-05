// What the site's worker takes from this repository: the room of a game and the function that opens its socket.
// Built into dist/server/chess-room.mjs (tools/build.mjs) and copied into the site as worker/chess-room.mjs.
export { GameRoom } from "./game-room";
export { openGameSocket } from "./open-socket";
export { roomIdOf } from "./room-path";
